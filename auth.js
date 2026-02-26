import jwt from "jsonwebtoken";
export function signToken(user, secret) {
  return jwt.sign({ uid: user.id, email: user.email, role: user.role }, secret, { expiresIn: "14d" });
}
export function requireAuth(secret) {
  return (req, res, next) => {
    const h = req.headers.authorization || "";
    const m = h.match(/^Bearer\s+(.+)$/i);
    if (!m) return res.status(401).json({ error: "missing_auth" });
    try { req.user = jwt.verify(m[1], secret); next(); }
    catch { return res.status(401).json({ error: "bad_token" }); }
  };
}
export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) return res.status(403).json({ error: "forbidden" });
    next();
  };
}
