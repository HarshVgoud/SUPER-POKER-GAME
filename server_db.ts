import fs from 'fs';
import path from 'path';
import { UserProfile } from './src/types';

const DB_FILE = path.join(process.cwd(), 'poker_db.json');

// Interface for persisted database
interface PokerDatabase {
  users: Record<string, UserProfile & { passwordHash?: string }>;
}

// Initial state
const defaultDb: PokerDatabase = {
  users: {}
};

// Ensure database file exists
function initDb() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(defaultDb, null, 2), 'utf-8');
    }
  } catch (err) {
    console.error('Error initializing poker_db.json database:', err);
  }
}

// Read database
export function readDb(): PokerDatabase {
  initDb();
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      return JSON.parse(content) as PokerDatabase;
    }
  } catch (err) {
    console.error('Error reading database file:', err);
  }
  return defaultDb;
}

// Write database
export function writeDb(db: PokerDatabase) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing database file:', err);
  }
}

// Get User by ID
export function getUser(userId: string): UserProfile | null {
  const db = readDb();
  const user = db.users[userId];
  if (!user) return null;
  // Return without password hash
  const { passwordHash, ...userProfile } = user;
  return userProfile;
}

// Get or Create Guest
export function createGuestUser(customName?: string): UserProfile {
  const db = readDb();
  const guestId = 'guest_' + Math.floor(100000 + Math.random() * 900000);
  const username = customName || `Guest_${Math.floor(1000 + Math.random() * 9000)}`;
  
  const guestProfile: UserProfile = {
    id: guestId,
    username,
    isGuest: true,
    coins: 10000, // starting coins
    loanAmount: 0,
    lastSpinTime: null
  };

  db.users[guestId] = guestProfile;
  writeDb(db);
  return guestProfile;
}

// Standard Sign-up
export function signUpUser(username: string, passwordPlain: string): { success: boolean; message: string; user?: UserProfile } {
  const db = readDb();
  
  // Check if username already exists
  const existingUser = Object.values(db.users).find(
    u => u.username.toLowerCase() === username.toLowerCase()
  );

  if (existingUser) {
    return { success: false, message: 'Username is already taken' };
  }

  const userId = 'user_' + Math.floor(100000 + Math.random() * 900000);
  const newUser: UserProfile & { passwordHash?: string } = {
    id: userId,
    username,
    isGuest: false,
    coins: 15000, // starting coins for registered users as reward
    loanAmount: 0,
    lastSpinTime: null,
    passwordHash: passwordPlain // For simplicity, we just save the plain representation or simple hash
  };

  db.users[userId] = newUser;
  writeDb(db);

  const { passwordHash, ...userRep } = newUser;
  return { success: true, message: 'Account created successfully', user: userRep };
}

// Standard Login
export function loginUser(username: string, passwordPlain: string): { success: boolean; message: string; user?: UserProfile } {
  const db = readDb();
  const foundUser = Object.values(db.users).find(
    u => u.username.toLowerCase() === username.toLowerCase() && u.passwordHash === passwordPlain
  );

  if (!foundUser) {
    return { success: false, message: 'Invalid username or password' };
  }

  const { passwordHash, ...userRep } = foundUser;
  return { success: true, message: 'Login successful', user: userRep };
}

// Update User balance / loan / spinwheel
export function updateUserEconomy(
  userId: string, 
  updates: { coins?: number; loanAmount?: number; lastSpinTime?: string | null }
): UserProfile | null {
  const db = readDb();
  const user = db.users[userId];
  if (!user) return null;

  if (updates.coins !== undefined) {
    user.coins = updates.coins;
  }
  if (updates.loanAmount !== undefined) {
    user.loanAmount = updates.loanAmount;
  }
  if (updates.lastSpinTime !== undefined) {
    user.lastSpinTime = updates.lastSpinTime;
  }

  db.users[userId] = user;
  writeDb(db);

  const { passwordHash, ...userProfile } = user;
  return userProfile;
}
