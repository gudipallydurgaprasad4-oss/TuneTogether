import { Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { z } from 'zod';
import { User, IUser } from '../models/User.js';
import { AuthenticatedRequest, signAuthToken } from '../middleware/auth.js';
import { uploadFileToStorage } from '../services/storageService.js';
import { generateCoverDataUri } from '../utils/artworkGenerator.js';

const registerSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(2, 'Username must be at least 2 characters')
      .max(30, 'Username cannot exceed 30 characters')
      .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, _, ., -'),
    email: z.string().trim().email('Please enter a valid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters').max(100),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Email or username is required'),
  password: z.string().min(1, 'Password is required'),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

const resetSchema = z
  .object({
    token: z.string().min(10, 'Invalid reset token'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

function sanitizeUser(user: IUser) {
  return {
    id: String(user._id),
    username: user.username,
    email: user.email,
    avatar: user.avatar,
    role: user.role,
    totalListeningSeconds: user.totalListeningSeconds,
    favourites: user.favourites.map(String),
    createdAt: user.createdAt,
  };
}

export async function register(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = registerSchema.parse(req.body);
  const emailLower = parsed.email.toLowerCase();

  const existing = await User.findOne({
    $or: [{ email: emailLower }, { username: parsed.username }],
  });
  if (existing) {
    res.status(409).json({
      error:
        existing.email === emailLower
          ? 'An account with this email already exists'
          : 'That username is already taken',
    });
    return;
  }

  let avatarUrl = generateCoverDataUri(parsed.username, 'English', 'Other', 3);
  if (req.file) {
    const stored = await uploadFileToStorage(
      req.file.buffer,
      'avatars',
      req.file.originalname,
      req.file.mimetype
    );
    avatarUrl = stored.url;
  }

  const passwordHash = await bcrypt.hash(parsed.password, 10);
  const user = await User.create({
    username: parsed.username,
    email: emailLower,
    passwordHash,
    avatar: avatarUrl,
    role: 'user',
  });

  const token = signAuthToken(user);
  res.status(201).json({
    token,
    user: sanitizeUser(user),
  });
}

export async function login(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = loginSchema.parse(req.body);
  const idLower = parsed.identifier.toLowerCase();

  const user = await User.findOne({
    $or: [{ email: idLower }, { username: parsed.identifier }],
  });

  if (!user) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const valid = await bcrypt.compare(parsed.password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const token = signAuthToken(user);
  res.json({
    token,
    user: sanitizeUser(user),
  });
}

export async function forgotPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { email } = forgotSchema.parse(req.body);
  const user = await User.findOne({ email: email.toLowerCase() });

  if (!user) {
    // Avoid user enumeration while staying helpful
    res.json({
      message: 'If an account matches that email, password reset instructions have been generated.',
    });
    return;
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');

  user.resetPasswordToken = hashedToken;
  user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();

  // In production, send rawToken via transactional email (Resend / SendGrid / SES).
  res.json({
    message:
      'Password reset token generated. Configure an email provider in production to deliver this automatically.',
    devResetToken: process.env.NODE_ENV !== 'production' ? rawToken : undefined,
  });
}

export async function resetPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = resetSchema.parse(req.body);
  const hashedToken = crypto.createHash('sha256').update(parsed.token).digest('hex');

  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpires: { $gt: new Date() },
  });

  if (!user) {
    res.status(400).json({ error: 'Reset token is invalid or has expired' });
    return;
  }

  user.passwordHash = await bcrypt.hash(parsed.password, 10);
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  res.json({ message: 'Password updated successfully. You can now log in.' });
}

export async function getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  res.json({ user: sanitizeUser(req.user) });
}
