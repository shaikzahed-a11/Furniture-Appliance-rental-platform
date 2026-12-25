"use strict";

const express = require("express");
const { randomUUID } = require("node:crypto");

module.exports = (db, auth) => {
  const router = express.Router();

  router.use(auth.requireAuth);

  router.get("/active", (req, res) => {
    const rentals = db.prepare(`
      SELECT * FROM orders
      WHERE user_id = ?
      AND status = 'Active'
      ORDER BY created_at DESC
    `).all(req.user.id);

    res.json({ rentals });
  });

  router.get("/requests", (req, res) => {
    const requests = db.prepare(`
      SELECT * FROM rental_requests
      WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id);

    res.json({ requests });
  });

  router.post("/requests", (req, res) => {
    const {
      orderId,
      type,
      preferredDate,
      notes = ""
    } = req.body || {};

    if (
      !["return", "extension"].includes(type) ||
      typeof preferredDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) ||
      preferredDate < new Date().toISOString().slice(0, 10) ||
      typeof notes !== "string" ||
      notes.length > 1000
    ) {
      return res.status(400).json({
        error: "Invalid request"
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
      INSERT INTO rental_requests (
        id, user_id, order_id,
        type, preferred_date, notes
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      id,
      req.user.id,
      orderId,
      type,
      preferredDate,
      notes
    );

    res.status(201).json({
      id,
      status: "Pending"
    });
  });

  return router;
};