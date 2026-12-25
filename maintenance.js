"use strict";

const express = require("express");
const { randomUUID } = require("node:crypto");

module.exports = (db, auth) => {
  const router = express.Router();

  router.use(auth.requireAuth);

  router.get("/", (req, res) => {
    const tickets = db.prepare(`
      SELECT * FROM maintenance
      WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id);

    res.json({ tickets });
  });

  router.post("/", (req, res) => {
    const {
      orderId,
      issueType,
      description,
      phone
    } = req.body || {};

    if (
      !["repair", "not-working", "damage", "other"].includes(
        issueType
      ) ||
      typeof description !== "string" ||
      description.trim().length < 10 ||
      description.length > 3000 ||
      typeof phone !== "string" ||
      !/^[0-9+() -]{10,20}$/.test(phone)
    ) {
      return res.status(400).json({
        error: "Invalid maintenance request"
      });
    }

    const rental = db.prepare(`
      SELECT 1 FROM orders
      WHERE id = ?
      AND user_id = ?
      AND status = 'Active'
    `).get(orderId, req.user.id);

    if (!rental) {
      return res.status(404).json({
        error: "Active rental not found"
      });
    }

    const id = randomUUID();

    db.prepare(`
      INSERT INTO maintenance (
        id, user_id, order_id,
        issue_type, description, phone
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.user.id,
      orderId,
      issueType,
      description.trim(),
      phone
    );

    res.status(201).json({
      id,
      status: "Open"
    });
  });

  return router;
};