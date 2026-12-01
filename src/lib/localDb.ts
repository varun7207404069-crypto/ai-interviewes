import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'local_db.json');

export interface LocalUser {
  id: string;
  full_name: string;
  email: string;
  password_hash: string;
  role: 'candidate' | 'recruiter' | 'admin';
  avatar_initials: string;
  created_at: string;
  updated_at: string;
}

export interface LocalUserProfile {
  id: string;
  email: string;
  full_name: string;
  role: string;
  avatar_initials: string;
  created_at: string;
  updated_at: string;
}

export interface LocalCandidate {
  id: string;
  user_id: string;
  name: string;
  email: string;
  role: string;
  department?: string;
  skills?: string[];
  experience_level?: string;
  education?: string;
  resume_url?: string;
  avatar_initials: string;
  created_at: string;
  updated_at: string;
}

export interface LocalRecruiterProfile {
  id: string;
  user_id: string;
  company_name: string;
  designation?: string;
  created_at: string;
  updated_at: string;
}

export interface LocalInterview {
  id: string;
  candidate_id: string;
  recruiter_id?: string;
  role: string;
  company: string;
  interview_type: string;
  status: string;
  scheduled_at: string;
  completed_at?: string;
  duration_minutes?: number;
  overall_score?: number;
  created_at: string;
  updated_at: string;
}

export interface LocalInterviewQuestion {
  id: string;
  interview_id: string;
  question_text: string;
  candidate_answer?: string;
  evaluation?: string;
  score?: number;
  question_order: number;
  created_at: string;
}

export interface LocalSubscription {
  id: string;
  user_id: string;
  tenant_id: string;
  plan_name: string;
  tier: string;
  credits_total: number;
  credits_remaining: number;
  price: number;
  billing_cycle: 'monthly' | 'annual';
  renewal_date: string;
  features: string[];
  created_at: string;
  updated_at: string;
}

interface LocalDatabaseSchema {
  users: LocalUser[];
  user_profiles: LocalUserProfile[];
  candidates: LocalCandidate[];
  recruiter_profiles: LocalRecruiterProfile[];
  interviews: LocalInterview[];
  interview_questions: LocalInterviewQuestion[];
  subscriptions?: LocalSubscription[];
  notifications?: any[];
  interview_bookings?: any[];
  recruiter_availability?: any[];
  [key: string]: any;
}

let cachedDb: LocalDatabaseSchema | null = null;

function getInitialDb(): LocalDatabaseSchema {
  const salt = bcrypt.genSaltSync(10);
  const defaultPasswordHash = bcrypt.hashSync('TestPass@123', salt);
  const now = new Date().toISOString();

  const candidateId = crypto.randomUUID();
  const recruiterId = crypto.randomUUID();
  const adminId = crypto.randomUUID();

  return {
    users: [
      {
        id: candidateId,
        full_name: 'Test Candidate',
        email: 'candidate@test.ai',
        password_hash: defaultPasswordHash,
        role: 'candidate',
        avatar_initials: 'TC',
        created_at: now,
        updated_at: now,
      },
      {
        id: recruiterId,
        full_name: 'Test Recruiter',
        email: 'recruiter@test.ai',
        password_hash: defaultPasswordHash,
        role: 'recruiter',
        avatar_initials: 'TR',
        created_at: now,
        updated_at: now,
      },
      {
        id: adminId,
        full_name: 'Super Admin',
        email: 'superadmin@test.ai',
        password_hash: defaultPasswordHash,
        role: 'admin',
        avatar_initials: 'SA',
        created_at: now,
        updated_at: now,
      },
    ],
    user_profiles: [
      {
        id: candidateId,
        email: 'candidate@test.ai',
        full_name: 'Test Candidate',
        role: 'candidate',
        avatar_initials: 'TC',
        created_at: now,
        updated_at: now,
      },
      {
        id: recruiterId,
        email: 'recruiter@test.ai',
        full_name: 'Test Recruiter',
        role: 'recruiter',
        avatar_initials: 'TR',
        created_at: now,
        updated_at: now,
      },
      {
        id: adminId,
        email: 'superadmin@test.ai',
        full_name: 'Super Admin',
        role: 'admin',
        avatar_initials: 'SA',
        created_at: now,
        updated_at: now,
      },
    ],
    candidates: [
      {
        id: crypto.randomUUID(),
        user_id: candidateId,
        name: 'Test Candidate',
        email: 'candidate@test.ai',
        role: 'Software Engineer',
        department: 'Engineering',
        skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL'],
        experience_level: 'Mid-Level',
        education: 'B.Tech in Computer Science',
        avatar_initials: 'TC',
        created_at: now,
        updated_at: now,
      },
    ],
    recruiter_profiles: [
      {
        id: crypto.randomUUID(),
        user_id: recruiterId,
        company_name: 'AI Smart Interviewer',
        designation: 'Lead Technical Recruiter',
        created_at: now,
        updated_at: now,
      },
    ],
    interviews: [],
    interview_questions: [],
    notifications: [],
    subscriptions: [],
    interview_bookings: [],
    recruiter_availability: [],
  };
}

function ensureDbFile(): LocalDatabaseSchema {
  if (cachedDb) return cachedDb;

  if (!fs.existsSync(DATA_DIR)) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    } catch {}
  }

  if (!fs.existsSync(DB_FILE)) {
    const initialDb = getInitialDb();
    writeDb(initialDb);
    return initialDb;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      if (!raw || !raw.trim()) {
        if (attempt < 2) {
          const end = Date.now() + 40;
          while (Date.now() < end) {}
          continue;
        }
        throw new Error('Empty database file');
      }

      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') throw new Error('Invalid db structure');

      let changed = false;
      if (!Array.isArray(parsed.users)) { parsed.users = []; changed = true; }
      if (!Array.isArray(parsed.user_profiles)) { parsed.user_profiles = []; changed = true; }
      if (!Array.isArray(parsed.candidates)) { parsed.candidates = []; changed = true; }
      if (!Array.isArray(parsed.recruiter_profiles)) { parsed.recruiter_profiles = []; changed = true; }
      if (!Array.isArray(parsed.interviews)) { parsed.interviews = []; changed = true; }
      if (!Array.isArray(parsed.interview_questions)) { parsed.interview_questions = []; changed = true; }
      if (!Array.isArray(parsed.notifications)) { parsed.notifications = []; changed = true; }
      if (!Array.isArray(parsed.subscriptions)) { parsed.subscriptions = []; changed = true; }
      if (!Array.isArray(parsed.interview_bookings)) { parsed.interview_bookings = []; changed = true; }

      if (!Array.isArray(parsed.recruiter_availability) || parsed.recruiter_availability.length === 0) {
        const d1 = new Date();
        d1.setDate(d1.getDate() + 1);
        const d1Str = d1.toISOString().split('T')[0];
        const d2 = new Date();
        d2.setDate(d2.getDate() + 2);
        const d2Str = d2.toISOString().split('T')[0];
        const recruiterId = parsed.users?.find((u: any) => u.role === 'recruiter')?.id || 'recruiter_default';

        parsed.recruiter_availability = [
          {
            id: 'slot_1',
            recruiter_id: recruiterId,
            slot_date: d1Str,
            start_time: '10:00',
            end_time: '10:30',
            duration_minutes: 30,
            status: 'available',
            notes: 'Standard Mock Interview Slot',
            created_at: new Date().toISOString(),
          },
          {
            id: 'slot_2',
            recruiter_id: recruiterId,
            slot_date: d1Str,
            start_time: '14:00',
            end_time: '14:30',
            duration_minutes: 30,
            status: 'available',
            notes: 'Afternoon Interview Slot',
            created_at: new Date().toISOString(),
          },
          {
            id: 'slot_3',
            recruiter_id: recruiterId,
            slot_date: d2Str,
            start_time: '11:00',
            end_time: '11:45',
            duration_minutes: 45,
            status: 'available',
            notes: 'In-Depth Technical Round',
            created_at: new Date().toISOString(),
          },
        ];
        changed = true;
      }

      if (changed) {
        writeDb(parsed);
      } else {
        cachedDb = parsed;
      }
      return parsed;
    } catch (err) {
      if (attempt < 2) {
        const end = Date.now() + 40;
        while (Date.now() < end) {}
        continue;
      }
      console.warn('[localDb] Read/parse error reading local_db.json:', err);
    }
  }

  if (cachedDb) return cachedDb;

  const fallback = getInitialDb();
  writeDb(fallback);
  return fallback;
}

function writeDb(data: LocalDatabaseSchema) {
  cachedDb = data;
  if (!fs.existsSync(DATA_DIR)) {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    } catch {}
  }
  try {
    const tmpFile = `${DB_FILE}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
    try {
      fs.renameSync(tmpFile, DB_FILE);
    } catch {
      fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
      try { fs.unlinkSync(tmpFile); } catch {}
    }
  } catch (err) {
    console.warn('[localDb] writeDb error:', err);
  }
}

export const localDb = {
  getUsers(): LocalUser[] {
    const db = ensureDbFile();
    return db.users;
  },

  findUserByEmail(email: string): LocalUser | undefined {
    const db = ensureDbFile();
    const normalized = email.trim().toLowerCase();
    return db.users.find((u) => u.email.toLowerCase() === normalized);
  },

  findUserById(id: string): LocalUser | undefined {
    const db = ensureDbFile();
    return db.users.find((u) => u.id === id);
  },

  getUserProfile(id: string): LocalUserProfile | undefined {
    const db = ensureDbFile();
    return db.user_profiles.find((p) => p.id === id);
  },

  createUser(user: Omit<LocalUser, 'id' | 'created_at' | 'updated_at'>): LocalUser {
    const db = ensureDbFile();
    const now = new Date().toISOString();
    const newUser: LocalUser = {
      ...user,
      id: crypto.randomUUID(),
      created_at: now,
      updated_at: now,
    };
    db.users.push(newUser);

    // Also add to user_profiles
    db.user_profiles.push({
      id: newUser.id,
      email: newUser.email,
      full_name: newUser.full_name,
      role: newUser.role,
      avatar_initials: newUser.avatar_initials,
      created_at: now,
      updated_at: now,
    });

    writeDb(db);
    return newUser;
  },

  upsertCandidate(candidate: Partial<LocalCandidate> & { user_id: string; email: string; name: string }): LocalCandidate {
    const db = ensureDbFile();
    const now = new Date().toISOString();
    const idx = db.candidates.findIndex((c) => c.email.toLowerCase() === candidate.email.toLowerCase() || c.user_id === candidate.user_id);

    if (idx >= 0) {
      db.candidates[idx] = {
        ...db.candidates[idx],
        ...candidate,
        updated_at: now,
      };
      writeDb(db);
      return db.candidates[idx];
    } else {
      const newCand: LocalCandidate = {
        id: crypto.randomUUID(),
        user_id: candidate.user_id,
        name: candidate.name,
        email: candidate.email.toLowerCase(),
        role: candidate.role || '',
        department: candidate.department || '',
        skills: candidate.skills || [],
        experience_level: candidate.experience_level || '',
        education: candidate.education || '',
        resume_url: candidate.resume_url || '',
        avatar_initials: candidate.avatar_initials || 'CD',
        created_at: now,
        updated_at: now,
      };
      db.candidates.push(newCand);
      writeDb(db);
      return newCand;
    }
  },

  createRecruiterProfile(profile: { user_id: string; company_name: string; designation?: string }): LocalRecruiterProfile {
    const db = ensureDbFile();
    const now = new Date().toISOString();
    const newProfile: LocalRecruiterProfile = {
      id: crypto.randomUUID(),
      user_id: profile.user_id,
      company_name: profile.company_name,
      designation: profile.designation || 'Technical Recruiter',
      created_at: now,
      updated_at: now,
    };
    db.recruiter_profiles.push(newProfile);
    writeDb(db);
    return newProfile;
  },

  getInterviews(candidateId?: string): LocalInterview[] {
    const db = ensureDbFile();
    if (candidateId) {
      return db.interviews.filter((i) => i.candidate_id === candidateId);
    }
    return db.interviews;
  },

  createInterview(interview: Omit<LocalInterview, 'id' | 'created_at' | 'updated_at'>): LocalInterview {
    const db = ensureDbFile();
    const now = new Date().toISOString();
    const newInterview: LocalInterview = {
      ...interview,
      id: crypto.randomUUID(),
      created_at: now,
      updated_at: now,
    };
    db.interviews.push(newInterview);
    writeDb(db);
    return newInterview;
  },

  getSubscription(userId: string): LocalSubscription | undefined {
    const db = ensureDbFile();
    if (!db.subscriptions) db.subscriptions = [];
    return db.subscriptions.find((s) => s.user_id === userId);
  },

  upsertSubscription(sub: Partial<LocalSubscription> & { user_id: string }): LocalSubscription {
    const db = ensureDbFile();
    if (!db.subscriptions) db.subscriptions = [];
    const now = new Date().toISOString();
    const renewal = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const idx = db.subscriptions.findIndex((s) => s.user_id === sub.user_id);

    if (idx >= 0) {
      db.subscriptions[idx] = {
        ...db.subscriptions[idx],
        ...sub,
        updated_at: now,
      };
      writeDb(db);
      return db.subscriptions[idx];
    } else {
      const newSub: LocalSubscription = {
        id: sub.id || `sub_${crypto.randomUUID()}`,
        user_id: sub.user_id,
        tenant_id: sub.tenant_id || 'default-tenant',
        plan_name: sub.plan_name || 'Starter Plan',
        tier: sub.tier || 'Starter',
        credits_total: sub.credits_total ?? 10000,
        credits_remaining: sub.credits_remaining ?? 10000,
        price: sub.price ?? 999,
        billing_cycle: sub.billing_cycle || 'monthly',
        renewal_date: sub.renewal_date || renewal,
        features: sub.features || [
          '100 AI Interactions/mo',
          '30 Voice Minutes/mo (AI voice)',
          '500 Emails/mo',
          '5 GB Storage',
          '5 Resume ATS Checks',
        ],
        created_at: now,
        updated_at: now,
      };
      db.subscriptions.push(newSub);
      writeDb(db);
      return newSub;
    }
  },

  addCredits(userId: string, credits: number): LocalSubscription {
    const db = ensureDbFile();
    if (!db.subscriptions) db.subscriptions = [];
    let sub = db.subscriptions.find((s) => s.user_id === userId);
    if (!sub) {
      sub = this.upsertSubscription({ user_id: userId });
    }
    sub.credits_total = (sub.credits_total || 0) + credits;
    sub.credits_remaining = (sub.credits_remaining || 0) + credits;
    sub.updated_at = new Date().toISOString();
    writeDb(db);
    return sub;
  },

  getTable(tableName: string): any[] {
    const db = ensureDbFile() as any;
    if (!Array.isArray(db[tableName])) {
      db[tableName] = [];
      writeDb(db);
    }
    return db[tableName];
  },

  saveTable(tableName: string, data: any[]) {
    const db = ensureDbFile() as any;
    db[tableName] = data;
    writeDb(db);
  },

  updateUserRole(userIdOrEmail: string, role: string) {
    const db = ensureDbFile();
    const key = userIdOrEmail.toLowerCase();
    let changed = false;

    db.users.forEach((u, i) => {
      if (u.id === userIdOrEmail || u.email.toLowerCase() === key) {
        db.users[i] = { ...u, role: role as any, updated_at: new Date().toISOString() };
        changed = true;
      }
    });

    db.user_profiles.forEach((p, i) => {
      if (p.id === userIdOrEmail || p.email.toLowerCase() === key) {
        db.user_profiles[i] = { ...p, role, updated_at: new Date().toISOString() };
        changed = true;
      }
    });

    if (changed) writeDb(db);
    return changed;
  },
};
