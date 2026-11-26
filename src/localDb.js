// Demo-only data layer. Everything lives in memory in this browser tab and
// resets on reload. It mirrors the small subset of a Realtime
// Database and Auth API that the admin app uses, so the UI works without a backend.

const pad = (n) => String(n).padStart(2, "0");
const dateOffset = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Fictional seed data
const seed = () => ({
  reservations: {
    r1: { date: dateOffset(0), time: "18:00", clientName: "Filan Fisteku", phone: "+389 70 000 001", price: 2000, notes: "Demo", isGenerated: false },
    r2: { date: dateOffset(0), time: "20:00", clientName: "Demo Klient 2", phone: "+389 70 000 002", price: 2400, notes: "", isGenerated: false },
    r3: { date: dateOffset(1), time: "19:00", clientName: "Demo Klient 3", phone: "+389 70 000 003", price: 2000, notes: "Turne e vogël", isGenerated: false },
    r4: { date: dateOffset(3), time: "21:00", clientName: "Demo Klient 4", phone: "+389 70 000 004", price: 2400, notes: "", isGenerated: false },
  },
  regularReservations: {
    g1: { dayOfWeek: 2, time: "18:00", clientName: "Ekipi Demo A", phone: "+389 70 000 010", price: 2000, notes: "", isActive: true },
    g2: { dayOfWeek: 4, time: "20:00", clientName: "Ekipi Demo B", phone: "+389 70 000 011", price: 2400, notes: "", isActive: true },
    g3: { dayOfWeek: 6, time: "19:00", clientName: "Ekipi Demo C", phone: "+389 70 000 012", price: 2000, notes: "", isActive: false },
  },
});

let tree = seed();
const dataListeners = new Set();
const authListeners = new Set();
let currentUser = null;

const split = (path) => (path || "").split("/").filter(Boolean);

const readAt = (path) => {
  let node = tree;
  for (const part of split(path)) {
    if (node == null || typeof node !== "object") return null;
    node = node[part];
  }
  return node === undefined ? null : JSON.parse(JSON.stringify(node));
};

// Remove empty objects, like Realtime Database does (an empty node is null)
const prune = (node) => {
  if (node == null || typeof node !== "object") return node;
  for (const key of Object.keys(node)) {
    const child = prune(node[key]);
    if (child == null || (typeof child === "object" && Object.keys(child).length === 0)) {
      delete node[key];
    } else {
      node[key] = child;
    }
  }
  return node;
};

const writeAt = (path, value) => {
  const parts = split(path);
  if (!parts.length) {
    tree = value && typeof value === "object" ? value : {};
  } else {
    let node = tree;
    for (const part of parts.slice(0, -1)) {
      if (node[part] == null || typeof node[part] !== "object") node[part] = {};
      node = node[part];
    }
    const last = parts[parts.length - 1];
    if (value === null || value === undefined) delete node[last];
    else node[last] = JSON.parse(JSON.stringify(value));
  }
  tree = prune(tree);
  if (!tree || typeof tree !== "object") tree = {};
};

const snapshot = (path, value) => ({
  key: split(path).slice(-1)[0] ?? null,
  val: () => value,
  exists: () => value !== null,
});

const notify = () => {
  for (const listener of dataListeners) {
    listener.cb(snapshot(listener.path, readAt(listener.path)));
  }
};

// ---- Database API ----
export const database = { demo: true };

export const ref = (_db, path = "") => ({ path: split(path).join("/") });

export const push = (parentRef) => {
  const key = "-" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return { path: `${parentRef.path}/${key}`, key };
};

export const set = async (targetRef, value) => {
  writeAt(targetRef.path, value);
  notify();
};

export const update = async (targetRef, updates) => {
  for (const [key, value] of Object.entries(updates || {})) {
    writeAt(`${targetRef.path}/${key}`, value);
  }
  notify();
};

export const remove = async (targetRef) => {
  writeAt(targetRef.path, null);
  notify();
};

export const get = async (targetRef) => snapshot(targetRef.path, readAt(targetRef.path));

export const onValue = (targetRef, callback) => {
  const listener = { path: targetRef.path, cb: callback };
  dataListeners.add(listener);
  setTimeout(() => callback(snapshot(targetRef.path, readAt(targetRef.path))), 0);
  return () => dataListeners.delete(listener);
};

// ---- Auth API ----
export const browserSessionPersistence = "session";
export const setPersistence = async () => {};

const authObject = {
  get currentUser() {
    return currentUser;
  },
  signOut: async () => {
    currentUser = null;
    authListeners.forEach((cb) => cb(null));
  },
};

export const getAuth = () => authObject;

// Demo login: any non-empty email and password is accepted.
export const signInWithEmailAndPassword = async (_auth, email, password) => {
  if (!email || !password) {
    const err = new Error("missing credentials");
    err.code = "auth/missing-credentials";
    throw err;
  }
  currentUser = { email };
  authListeners.forEach((cb) => cb(currentUser));
  return { user: currentUser };
};

export const onAuthStateChanged = (_auth, callback) => {
  authListeners.add(callback);
  setTimeout(() => callback(currentUser), 0);
  return () => authListeners.delete(callback);
};
