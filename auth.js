"use strict";

module.exports = (db) => ({
  requireAuth(req, res, next) {
    if (!req.session || !req.session.userId) {
      return res.status(401).json({
        error: "Please log in"
      });
    }

    const user = db.prepare(`
      SELECT id, name, email, phone, role
      FROM users
      WHERE id = ?
    `).get(req.session.userId);

    if (!user) {
      return res.status(401).json({
        error: "Session expired"
      });
    }

    req.user = user;
    next();
  },

  requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== "admin") {
      return res.status(403).json({
        error: "Admin access required"
      });
    }

    next();
  }
});