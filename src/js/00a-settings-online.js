import {CFG} from './00-settings.js';
// ===== SETTINGS: Online: the leaderboards (Firebase) =====
// Part of CFG (see 00-settings.js). The game talks to Firebase straight from the phone (no extra code to load):
// an automatic account (Firebase Authentication, "Anonymous") and the scores in the Firestore database.
// Nothing is sent until the player joins in the Leaderboard window (Settings → Online).
// The rules that keep the database safe are in firebase/firestore.rules: paste them into the Firebase website
// (Firestore Database → Rules) whenever they change.
Object.assign(CFG, {
  online: {
    // From the Firebase website (Project settings → Your apps). These are meant to be public: what may be read and
    // written is decided by the rules, not by keeping these secret.
    firebase: {apiKey: 'AIzaSyDbeM01nJ-RvybSB8K-hjS7EUAt6PyIdS4', projectId: 'knoflook-idle'},
    // The boards: id (the field in the database), name (its button), what the number is (unit after it).
    boards: [
      {id: 'depth', name: 'Depth',  says: 'Deepest depth ever reached'},
      {id: 'level', name: 'Level',  says: 'Highest total level (all skills added up)'},
      {id: 'asc',   name: 'Ascend', says: 'Times ascended'},
      {id: 'fish',  name: 'Fish',   says: 'Heaviest fish caught', unit: ' kg'},
    ],
    // Google sign-in: the "Web client ID" from Firebase (Authentication → Sign-in method → Google → Web SDK
    // configuration). Empty: the sign-in window says Google isn't set up yet (playing as a guest still works).
    googleClientId: '104981782665-m1gp38cpk0sifmud1slrr4c4ka49ugpe.apps.googleusercontent.com',
    // Saves online (saves/<account id>, zipped): sent every "cloudEvery" seconds while playing and when you leave
    // the game, never sooner than "cloudGap" after the last one (the rules refuse within 10 s).
    cloudEvery: 180, cloudGap: 15,
    // Players at the lake: the Realtime Database (fast, for moving about). Up to lakeMax players fish together
    // (friends first, then anyone); you send where you are about sendEvery seconds while moving (every beat seconds
    // standing still). Someone not heard from in "gone" seconds isn't shown.
    rtdb: 'https://knoflook-idle-default-rtdb.europe-west1.firebasedatabase.app',
    lakeMax: 6, sendEvery: 0.33, beat: 5, gone: 15,
    top: 50,              // how many players each board shows
    every: 180,           // seconds between automatic score updates while playing (only when a best went up)
    minGap: 30,           // never sooner than this after the last update (the rules refuse updates within 20 s)
    name: {min: 2, max: 16},   // name length; letters, digits, spaces and _ . - only (the rules check this too)
  },
});
