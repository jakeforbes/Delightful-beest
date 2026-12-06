// Rapier collision groups, shared by the session and the things it spawns.
// A collider's groups are (membership << 16) | filter.

export const G_WORLD = 0x0001;
export const G_LID = 0x0002;
export const G_LOOSE = 0x0004;
export const G_GROUND = 0x0008; // the ground only (the lid lands on it, but passes the box walls)
export const G_THROWN = 0x0010; // things that can be thrown out of view (the invisible walls let them pass)
export const groups = (member, filter) => (member << 16) | filter;
