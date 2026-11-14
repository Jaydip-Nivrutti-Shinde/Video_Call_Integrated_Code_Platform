const express = require('express');
const adminMiddleware = require('../middlewares/adminMiddleware');
const videoRouter =  express.Router();
const {generateUploadSignature,saveVideoMetadata,deleteVideo} = require("../controllers/videoSection")
const { route, id, fail } = require('../utils/http');
const { resourcesAllowed } = require('../utils/accessPolicy');
videoRouter.get('/stream/:problemId', require('../middlewares/userMiddleware'), route(async (req, res) => {
    const problemId = id(req.params.problemId);
    await resourcesAllowed(req.user, problemId);
    const video = await require('../models/solutionVideo').findOne({ problemId });
    if (!video) fail(404, 'Video not found');
    const url = video.deliveryType === 'authenticated'
        ? require('cloudinary').v2.utils.private_download_url(video.cloudinaryPublicId, video.format || 'mp4', { resource_type: 'video', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 120, attachment: false })
        : video.secureUrl;
    const stream = await require('axios').get(url, { responseType: 'stream', timeout: 20000, maxRedirects: 2,
        headers: req.headers.range ? { Range: req.headers.range } : {}, validateStatus: status => [200, 206, 416].includes(status) });
    res.status(stream.status);
    for (const header of ['content-type', 'content-length', 'content-range', 'accept-ranges']) if (stream.headers[header]) res.setHeader(header, stream.headers[header]);
    stream.data.on('error', () => res.destroy());
    res.on('close', () => stream.data.destroy());
    stream.data.pipe(res);
}));

videoRouter.get("/create/:problemId",adminMiddleware,generateUploadSignature);
videoRouter.post('/protect/:problemId', adminMiddleware, route(async (req, res) => {
    const Video = require('../models/solutionVideo');
    const video = await Video.findOne({ problemId: id(req.params.problemId) });
    if (!video) fail(404, 'Video not found');
    if (video.deliveryType !== 'authenticated') {
        const cloud = require('cloudinary').v2;
        if (!process.env.CLOUDINARY_API_SECRET) fail(503, 'Video storage is not configured');
        let resource;
        try { resource = await cloud.uploader.rename(video.cloudinaryPublicId, video.cloudinaryPublicId, { resource_type: 'video', type: 'upload', to_type: 'authenticated', overwrite: false, invalidate: true }); }
        catch (error) {
            // Recover when Cloudinary completed a prior migration but saving metadata was interrupted.
            if (error.http_code !== 404) throw error;
            resource = await cloud.api.resource(video.cloudinaryPublicId, { resource_type: 'video', type: 'authenticated' });
        }
        if (resource.public_id !== video.cloudinaryPublicId || resource.type !== 'authenticated') fail(502, 'Storage did not confirm private delivery. Retry the migration.');
        video.deliveryType = 'authenticated';
        video.format = resource.format || video.format || 'mp4';
        video.secureUrl = resource.secure_url || cloud.url(video.cloudinaryPublicId, { resource_type: 'video', type: 'authenticated', secure: true, format: video.format });
        video.thumbnailUrl = undefined;
        await video.save();
    }
    res.json({ protected: true, message: 'Private video delivery is enabled. Old public links expire after CDN invalidation propagates.' });
}));
videoRouter.post("/save",adminMiddleware,saveVideoMetadata);
videoRouter.delete("/delete/:problemId",adminMiddleware,deleteVideo);


module.exports = videoRouter;
