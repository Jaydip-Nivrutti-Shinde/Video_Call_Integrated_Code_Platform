const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { startFixture, problemPayload } = require('./support/fixture');
async function main() {
  const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const fixture = await startFixture();
  let browser, vite;
  try {
    const Problem = require('../src/models/problem');
    const Submission = require('../src/models/submissions');
    const Contest = require('../src/models/contest');
    const Registration = require('../src/models/contestRegistration');
    const problem = await Problem.create({
      ...problemPayload({ title: 'Find the missing number' }),
      problemCreator: fixture.admin._id,
    });
    await Submission.create({
      userId: fixture.user._id,
      problemId: problem._id,
      code: '// accepted',
      language: 'javascript',
      status: 'accepted',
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
    const errors = [];
    const admin = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const coder = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    await admin.addCookies([
      { name: 'token', value: fixture.adminToken, url: origin },
    ]);
    await coder.addCookies([
      { name: 'token', value: fixture.userToken, url: origin },
    ]);
    const page = await coder.newPage(),
      adminPage = await admin.newPage();
    for (const p of [page, adminPage]) {
      p.setDefaultTimeout(30000);
      p.on('pageerror', (error) => errors.push(error.message));
    }
    await page.goto(origin);
    await page
      .getByRole('heading', { name: 'Welcome back, Test User.' })
      .waitFor();
    await page.getByRole('link', { name: 'Open my profile' }).click();
    await page
      .getByRole('heading', { name: 'My profile', exact: true })
      .waitFor();
    await page
      .getByRole('heading', { name: 'Consistency, one day at a time' })
      .waitFor();
    await page.getByRole('button', { name: 'Edit profile' }).click();
    await page
      .getByRole('textbox', { name: 'About you' })
      .fill('Learning algorithms, one challenge at a time.');
    await page
      .getByRole('textbox', { name: 'Location', exact: true })
      .fill('Mumbai, India');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await page.getByText('Profile updated successfully.').waitFor();
    await page.getByText('Mumbai, India', { exact: true }).waitFor();
    await page.screenshot({
      path: '/tmp/codearena-profile-desktop.png',
      fullPage: true,
    });
    await page.getByRole('tab', { name: 'Solved problems' }).click();
    await page.getByRole('link', { name: problem.title }).waitFor();
    await page.reload();
    await page
      .getByRole('heading', { name: 'My profile', exact: true })
      .waitFor();
    console.log(
      'PASS: avatar opens profile, real stats, edit persistence, solved tab and direct reload',
    );

    await page.getByRole('link', { name: 'Community', exact: true }).click();
    await page
      .getByRole('textbox', { name: 'Search coders' })
      .fill('Test Admin');
    await page.getByRole('button', { name: 'Follow', exact: true }).click();
    await page.getByRole('button', { name: 'Unfollow', exact: true }).waitFor();
    await page.getByRole('link', { name: 'View profile', exact: true }).click();
    await page
      .getByRole('button', { name: '1 Followers', exact: true })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('link', { name: 'T Test User' })
      .waitFor();
    await page.getByRole('button', { name: 'Close connections' }).click();
    console.log('PASS: community search, follow and public follower list');

    await adminPage.goto(origin + '/admin/contests/new');
    await adminPage
      .getByRole('textbox', { name: 'Contest title' })
      .fill('Browser Weekend Sprint');
    await adminPage
      .getByRole('textbox', { name: 'Description and rules' })
      .fill('Solve the library challenges. Have fun and learn.');
    const localDate = (d) => {
      const offset = d.getTimezoneOffset();
      return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 16);
    };
    await adminPage
      .getByLabel('Starts at', { exact: true })
      .fill(localDate(new Date(Date.now() + 3600000)));
    await adminPage
      .getByLabel('Ends at', { exact: true })
      .fill(localDate(new Date(Date.now() + 7200000)));
    await adminPage.getByRole('checkbox').check();
    await adminPage
      .getByRole('button', { name: 'Create contest', exact: true })
      .click();
    await adminPage.waitForURL(/\/contests\/[a-f\d]+$/);
    const contest = await Contest.findOne({ title: 'Browser Weekend Sprint' });
    assert.ok(contest);
    await page.goto(origin + `/contests/${contest._id}`);
    await page.getByRole('button', { name: 'Register for contest' }).click();
    await page.getByText('You’re registered. Good luck!').waitFor();
    assert.equal(
      await Registration.countDocuments({
        contestId: contest._id,
        userId: fixture.user._id,
      }),
      1,
    );
    await page.getByRole('button', { name: 'Withdraw registration' }).click();
    await page.getByRole('button', { name: 'Register for contest' }).click();
    await page.getByRole('button', { name: 'Withdraw registration' }).waitFor();
    await Contest.updateOne(
      { _id: contest._id },
      { $set: { startsAt: new Date(Date.now() - 600000) } },
    );
    await page.getByRole('button', { name: 'Refresh standings' }).click();
    await page.getByRole('link', { name: 'Solve problem' }).waitFor();
    await page.getByRole('link', { name: 'Solve problem' }).click();
    await page.getByText('Contest submission mode', { exact: false }).waitFor();
    await page.locator('.monaco-editor').first().waitFor();
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await page.getByRole('heading', { name: /Accepted/ }).waitFor();
    const contestSubmissions = await Submission.find({
      contestId: contest._id,
    });
    assert.equal(contestSubmissions.length, 1);
    assert.equal(contestSubmissions[0].status, 'accepted');
    await page
      .getByRole('link', { name: 'Return to contest and standings' })
      .click();
    await page.getByText('Rank #1', { exact: true }).waitFor();
    await page.screenshot({
      path: '/tmp/codearena-contest-desktop.png',
      fullPage: true,
    });
    console.log(
      'PASS: admin contest form, registration/withdrawal, local Monaco, contest submission and live rank',
    );

    await Contest.updateOne(
      { _id: contest._id },
      { $set: { endsAt: new Date(Date.now() - 1) } },
    );
    await adminPage.reload();
    await adminPage
      .getByRole('button', { name: 'Publish final results' })
      .click();
    await adminPage
      .getByText('Final results published for everyone.')
      .waitFor();
    await page.reload();
    await page
      .getByRole('heading', { name: 'Final leaderboard', exact: true })
      .waitFor();
    await page.getByRole('link', { name: 'Open my profile' }).click();
    await page.getByRole('tab', { name: 'Contest history' }).click();
    await page.getByRole('cell', { name: '#1', exact: true }).waitFor();
    console.log(
      'PASS: admin result publication, shared final leaderboard and profile contest rank',
    );

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('tab', { name: 'Overview', exact: true }).click();
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: '/tmp/codearena-profile-mobile.png',
      fullPage: true,
    });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      'Mobile profile must not overflow',
    );
    await page.getByRole('link', { name: 'Contests', exact: true }).click();
    await page.getByRole('heading', { name: 'Enter the arena.' }).waitFor();
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: '/tmp/codearena-contests-mobile.png',
      fullPage: true,
    });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      'Mobile contests must not overflow',
    );
    await page.goto(origin + `/problem/${problem._id}`);
    const mobileEditor = page.locator('.monaco-editor').first();
    await mobileEditor.waitFor();
    assert.ok(
      (await mobileEditor.boundingBox()).height > 200,
      'Mobile code editor must have usable height',
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      'Mobile workspace must not overflow',
    );
    assert.deepEqual(errors, []);
    console.log('PASS: mobile layouts and no frontend runtime exceptions');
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
