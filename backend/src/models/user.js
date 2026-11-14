const mongoose = require("mongoose");
const {Schema} = mongoose;

const userSchema = new mongoose.Schema(
    {
        firstName: {
            type: String,
            required: true,
            minLength: 3,
            maxLength: 20,
            trim: true
        },
        lastName: {
            type: String,
            minLength: 3,
            maxLength: 20,
            trim: true
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            immutable: true
        },
        age: {
            type: Number
        },
        bio: { type: String, trim: true, maxlength: 500, default: '' },
        location: { type: String, trim: true, maxlength: 100, default: '' },
        website: { type: String, trim: true, maxlength: 200, default: '' },
        github: { type: String, trim: true, maxlength: 200, default: '' },
        timezone: { type: String, default: 'Asia/Kolkata' },
        privacy: {
            visibility: { type: String, enum: ['public', 'followers', 'private'], default: 'public' },
            discoverable: { type: Boolean, default: true },
            showActivity: { type: Boolean, default: false },
            showConnections: { type: Boolean, default: true },
            showLocation: { type: Boolean, default: false },
            notifyFollows: { type: Boolean, default: true },
            notifyContests: { type: Boolean, default: true }
        },
        subscription: {
            expiresAt: { type: Date, default: null },
            grantedBy: { type: Schema.Types.ObjectId, ref: 'User' }
        },
        role: {
            type: String,
            enum: ['admin', 'user'],
            default: 'user'
        },
        problemSolved: {
           type:[{
            type:Schema.Types.ObjectId,
            ref:'problem',
            }],
        },
        password: {
            type: String,
            required: true
        }
    },
    {
        timestamps: true
    }
);

userSchema.post('findOneAndDelete', async function (userInfo) {
    if (userInfo) {
      await mongoose.model('submission').deleteMany({ userId: userInfo._id });
      await require('./follow').deleteMany({ $or: [{ follower: userInfo._id }, { following: userInfo._id }] });
      await require('./contestRegistration').deleteMany({ userId: userInfo._id });
      await require('./userBlock').deleteMany({ $or: [{ blocker: userInfo._id }, { blocked: userInfo._id }] });
      await require('./notification').deleteMany({ $or: [{ userId: userInfo._id }, { actorId: userInfo._id }] });
      await require('./notificationRead').deleteMany({ userId: userInfo._id });
      await require('./gameSession').deleteMany({ userId: userInfo._id });
    }
});

// Standard capitalized model name
const User = mongoose.model("User", userSchema);

module.exports = User;
