const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { startFixture, problemPayload } = require('./support/fixture');
const { catalog } = require('../src/games/engine');
async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const fixture = await startFixture();
  let browser,
    vite,
    diagnosticPage,
    diagnosticErrors = [];
  try {
    const Problem = require('../src/models/problem'),
      Game = require('../src/models/gameSession'),
      Contest = require('../src/models/contest');
    const problem = await Problem.create({
      ...problemPayload({ title: 'Privacy Browser Challenge' }),
      problemCreator: fixture.admin._id,
    });
    const frontend = path.resolve(__dirname, '../../frontend');
    process.env.VITE_API_URL = '/api';
    const { createServer } = await import(
      pathToFileURL(path.join(frontend, 'node_modules/vite/dist/node/index.js'))
    );
    vite = await createServer({
      root: frontend,
      configFile: path.join(frontend, 'vite.config.js'),
      server: {
        host: '127.0.0.1',
        port: 0,
        proxy: {
          '/api': {
            target: fixture.baseURL,
            rewrite: (url) => url.replace(/^\/api/, ''),
          },
        },
      },
    });
    await vite.listen();
    const origin = `http://127.0.0.1:${vite.httpServer.address().port}`;
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : {}),
      args: ['--no-sandbox'],
    });
    const coder = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      }),
      admin = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      });
    await coder.addCookies([
      { name: 'token', value: fixture.userToken, url: origin },
    ]);
    await admin.addCookies([
      { name: 'token', value: fixture.adminToken, url: origin },
    ]);
    const page = await coder.newPage(),
      adminPage = await admin.newPage(),
      errors = [];
    diagnosticErrors = errors;
    diagnosticPage = page;
    for (const p of [page, adminPage]) {
      p.setDefaultTimeout(30000);
      p.on('pageerror', (error) => errors.push(error.message));
    }
    async function api(method, route, body, token = fixture.adminToken) {
      const response = await fetch(fixture.baseURL + route, {
        method,
        headers: {
          Cookie: `token=${token}`,
          'Content-Type': 'application/json',
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const data = await response.json();
      assert.ok(response.ok, `${method} ${route}: ${JSON.stringify(data)}`);
      return data;
    }
    await page.goto(origin + '/settings');
    await page.getByLabel('Who can view my profile?').selectOption('private');
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await page.getByText('Your privacy preferences are saved.').waitFor();
    await adminPage.goto(origin + `/profile/${fixture.user._id}`);
    await adminPage
      .getByText('This profile is private', { exact: true })
      .waitFor();
    assert.equal(
      await adminPage.getByText(fixture.user.email, { exact: true }).count(),
      0,
    );
    await page.getByLabel('Who can view my profile?').selectOption('public');
    await page.getByRole('button', { name: 'Save preferences' }).click();
    await page.getByText('Your privacy preferences are saved.').waitFor();
    await api('PUT', `/profiles/${fixture.user._id}/follow`);
    await page.goto(origin + '/notifications');
    await page.getByText('A new follower', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Mark all as read' }).click();
    await page.getByText('0 unread', { exact: true }).waitFor();
    await page
      .getByRole('link', { name: 'Notifications', exact: true })
      .waitFor();
    console.log(
      'PASS: private profiles, settings persistence, follower notifications and read receipts',
    );

    await page.goto(origin + `/problem/${problem._id}`);
    await page.getByRole('button', { name: 'Solutions', exact: true }).click();
    await page
      .getByRole('heading', { name: 'Learn more with Arena Pro' })
      .waitFor();
    await adminPage.goto(origin + '/admin/subscriptions');
    const expiry = new Date(Date.now() + 7 * 86400000);
    const localExpiry = new Date(
      expiry.getTime() - expiry.getTimezoneOffset() * 60000,
    )
      .toISOString()
      .slice(0, 16);
    await adminPage
      .getByRole('textbox', { name: 'Search subscription users' })
      .waitFor();
    await adminPage
      .getByLabel('Expiry for Test User', { exact: true })
      .fill(localExpiry);
    await adminPage
      .getByRole('button', { name: 'Grant Pro', exact: true })
      .click();
    await adminPage
      .getByText('Pro access updated. The user has been notified.')
      .waitFor();
    assert.equal(
      new Date(
        (await require('../src/models/user').findById(fixture.user._id))
          .subscription.expiresAt,
      ).getTime(),
      new Date(localExpiry).getTime(),
    );
    await page.reload();
    await page.getByRole('button', { name: 'Solutions', exact: true }).click();
    await page
      .getByText('// Reference test fixture', { exact: true })
      .first()
      .waitFor();
    console.log(
      'PASS: free-plan learning gate, admin Pro activation and protected solution access',
    );

    const expressions = {
      '1,2,3,4': '(1+3)*(2+4)',
      '3,3,4,4': '3*4+3*4',
      '1,3,4,6': '6/(1-3/4)',
      '1,2,4,8': '(8+4)*2*1',
    };
    async function clickMove(locator) {
      const responsePromise = page.waitForResponse(
        (r) =>
          /\/games\/sessions\/[^/]+\/action$/.test(new URL(r.url()).pathname) &&
          r.request().method() === 'POST',
      );
      await locator.click();
      const response = await responsePromise;
      const result = await response.json();
      assert.equal(response.status(), 200, JSON.stringify(result));
      await page.waitForFunction(
        (version) =>
          document.querySelector('.game-play-surface')?.dataset.version ===
          String(version),
        result.version,
      );
      return result;
    }
    for (const game of catalog) {
      await page.goto(origin + `/games/${game.id}`);
      await page
        .getByRole('heading', { name: game.name, exact: true })
        .waitFor();
      await page.locator('.game-play-surface').waitFor();
      let record = await Game.findOne({
        userId: fixture.user._id,
        gameId: game.id,
        status: 'active',
      });
      assert.ok(record);
      if (game.kind === 'quiz')
        while (record.status === 'active') {
          if (game.id === 'operators')
            await clickMove(
              page.getByRole('button', {
                name: `Choose ${{ '+': '+', '-': '−', '*': '×', '/': '÷' }[record.state.question.answer]}`,
                exact: true,
              }),
            );
          else {
            await page
              .getByRole('textbox', { name: 'Your answer', exact: true })
              .fill(String(record.state.question.answer));
            await clickMove(
              page.getByRole('button', { name: 'Check answer', exact: true }),
            );
          }
          record = await Game.findById(record._id);
        }
      if (game.kind === 'board')
        for (let i = 0; i < record.state.clues.length; i++)
          if (!record.state.clues[i]) {
            await page.locator('.puzzle-grid .game-cell').nth(i).click();
            await clickMove(
              page.getByRole('button', {
                name: `Fill ${record.state.solution[i]}`,
                exact: true,
              }),
            );
          }
      if (game.kind === 'expression') {
        await page
          .getByRole('textbox', { name: 'Expression', exact: true })
          .fill(
            expressions[
              [...record.state.numbers].sort((a, b) => a - b).join(',')
            ],
          );
        await clickMove(
          page.getByRole('button', { name: 'Check expression', exact: true }),
        );
      }
      if (game.kind === 'order')
        for (let n = 1; n <= 16; n++)
          await clickMove(
            page.getByRole('button', { name: `Number ${n}`, exact: true }),
          );
      if (game.kind === 'maze')
        for (const index of [1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12])
          await clickMove(page.locator('.maze-grid .game-cell').nth(index));
      if (game.kind === 'memory')
        while (record.status === 'active') {
          const input = page.getByRole('textbox', {
            name: 'Remembered digits',
            exact: true,
          });
          await input.fill(record.state.sequence); // Playwright waits until the reveal period ends.
          await clickMove(
            page.getByRole('button', { name: 'Check sequence', exact: true }),
          );
          record = await Game.findById(record._id);
        }
      await page
        .getByRole('heading', { name: 'Nicely played.', exact: true })
        .waitFor();
      assert.equal((await Game.findById(record._id)).status, 'won', game.id);
      console.log(
        `PASS: ${game.name} completed through its real UI and persisted`,
      );
    }
    await page.goto(origin + '/games');
    await page.getByRole('heading', { name: 'Your recent rounds' }).waitFor();
    assert.equal(
      await page
        .getByRole('button', { name: 'Video call', exact: true })
        .count(),
      0,
    );
    assert.equal(await page.locator('.arena-table tbody tr').count(), 10);
    await page.screenshot({
      path: '/tmp/codearena-games-desktop.png',
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: '/tmp/codearena-games-mobile.png',
      fullPage: true,
    });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.goto(origin + '/games/mini-sudoku');
    await page.locator('.puzzle-grid').waitFor();
    await page.screenshot({
      path: '/tmp/codearena-sudoku-mobile.png',
      fullPage: true,
    });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.setViewportSize({ width: 1440, height: 1000 });
    console.log(
      'PASS: all ten game results, account history and mobile game layouts',
    );

    const contest = await api('POST', '/contests', {
      title: 'Independent Coding Exam',
      description: 'No learning aids. Type your own solution.',
      startsAt: new Date(Date.now() + 3600000),
      endsAt: new Date(Date.now() + 7200000),
      problems: [String(problem._id)],
    });
    await page.goto(origin + '/notifications');
    await page.getByText('New contest announced', { exact: true }).waitFor();
    await page.goto(origin + `/contests/${contest._id}`);
    await page.getByRole('button', { name: 'Register for contest' }).click();
    await page.getByRole('button', { name: 'Withdraw registration' }).waitFor();
    await Contest.updateOne(
      { _id: contest._id },
      { $set: { startsAt: new Date(Date.now() - 60000) } },
    );
    await page.reload();
    await page
      .getByRole('link', { name: 'Solve problem', exact: true })
      .click();
    await page.locator('.monaco-editor').first().waitFor();
    for (const name of ['Solutions', 'Editorial', 'ChatAI', 'Submissions'])
      assert.equal(
        await page.getByRole('button', { name, exact: true }).count(),
        0,
        name,
      );
    for (const type of ['copy', 'cut', 'paste', 'drop'])
      assert.equal(
        await page.evaluate(
          (type) =>
            document.dispatchEvent(
              new Event(type, { bubbles: true, cancelable: true }),
            ),
          type,
        ),
        false,
        type,
      );
    await page
      .getByText(
        'Copy, cut, paste and drag/drop are disabled during this contest.',
        { exact: false },
      )
      .waitFor();
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await page.getByRole('heading', { name: /Accepted/ }).waitFor();
    await page.screenshot({
      path: '/tmp/codearena-strict-contest.png',
      fullPage: true,
    });
    await page.goto(origin + `/problem/${problem._id}`); // Removing the query must preserve exam mode.
    await page.getByText('Contest submission mode', { exact: true }).waitFor();
    assert.equal(
      await page
        .getByRole('button', { name: 'Solutions', exact: true })
        .count(),
      0,
    );
    assert.equal(
      await page.getByRole('navigation', { name: 'Main navigation' }).count(),
      0,
    );
    await Contest.updateOne(
      { _id: contest._id },
      { $set: { endsAt: new Date(Date.now() - 1) } },
    );
    await page.goto(origin + `/problem/${problem._id}`);
    await page
      .getByRole('button', { name: 'Solutions', exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(() =>
        document.dispatchEvent(new Event('paste', { cancelable: true })),
      ),
      true,
    );
    assert.deepEqual(errors, []);
    console.log(
      'PASS: contest announcement, strict UI, clipboard blocks, query bypass protection and post-contest restoration',
    );
  } catch (error) {
    console.error('Page errors:', diagnosticErrors);
    if (diagnosticPage) {
      console.error(
        'Browser diagnostic:',
        (await diagnosticPage.locator('body').innerText()).slice(0, 4000),
      );
      await diagnosticPage.screenshot({
        path: '/tmp/codearena-browser-failure.png',
        fullPage: true,
      });
    }
    throw error;
  } finally {
    await browser?.close();
    await vite?.close();
    await fixture.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
