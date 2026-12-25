"use strict";

const express = require("express");
const { randomUUID } = require("node:crypto");

module.exports = (db, auth) => {
  const router = express.Router();

  router.use(auth.requireAuth, auth.requireAdmin);

  router.get("/overview", (req, res) => {
    const active = db.prepare(`
      SELECT
        COUNT(*) AS n,
        COALESCE(SUM(monthly_total), 0) AS mrr
      FROM orders
      WHERE status = 'Active'
    `).get();

    const products = db.prepare(`
      SELECT COUNT(*) AS n
      FROM products
      WHERE active = 1
    `).get();

    const tickets = db.prepare(`
      SELECT COUNT(*) AS n
      FROM maintenance
      WHERE status != 'Resolved'
    `).get();

    res.json({
      activeRentals: active.n,
      mrr: active.mrr,
      products: products.n,
      openTickets: tickets.n
    });
  });

  router.get("/orders", (req, res) => {
    const orders = db.prepare(`
      SELECT * FROM orders
      ORDER BY created_at DESC
      LIMIT 200
    `).all();

    res.json({ orders });
  });

  router.patch("/orders/:id", (req, res) => {
    const { status } = req.body || {};

    if (
      !["Pending", "Active", "Completed", "Cancelled"].includes(
        status
      )
    ) {
      return res.status(400).json({
        error: "Invalid status"
      });
    }

    const result = db.prepare(`
      UPDATE orders
      SET status = ?
      WHERE id = ?
    `).run(status, req.params.id);

    if (!result.changes) {
      return res.status(404).json({
        error: "Order not found"
      });
    }

    res.json({
      message: "Order updated"
    });
  });

  router.get("/users", (req, res) => {
    const users = db.prepare(`
      SELECT id, name, email, phone, role, created_at
      FROM users
      ORDER BY created_at DESC
      LIMIT 200
    `).all();

    res.json({ users });
  });

  router.get("/maintenance", (req, res) => {
    const tickets = db.prepare(`
      SELECT * FROM maintenance
      ORDER BY created_at DESC
      LIMIT 200
    `).all();

    res.json({ tickets });
  });

  router.patch("/maintenance/:id", (req, res) => {
    const { status } = req.body || {};

    if (
      !["Open", "In Progress", "Resolved"].includes(status)
    ) {
      return res.status(400).json({
        error: "Invalid status"
      });
    }

    const resolvedAt =
      status === "Resolved"
        ? new Date().toISOString()
        : null;

    const result = db.prepare(`
      UPDATE maintenance
      SET status = ?, resolved_at = ?
      WHERE id = ?
    `).run(status, resolvedAt, req.params.id);

    if (!result.changes) {
      return res.status(404).json({
        error: "Ticket not found"
      });
    }

    res.json({
      message: "Maintenance request updated"
    });
  });

  router.get("/requests", (req, res) => {
    const requests = db.prepare(`
      SELECT * FROM rental_requests
      ORDER BY created_at DESC
      LIMIT 200
    `).all();

    res.json({ requests });
  });

  router.patch("/requests/:id", (req, res) => {
    const { status } = req.body || {};

    if (
      !["Pending", "Approved", "Rejected"].includes(status)
    ) {
      return res.status(400).json({
        error: "Invalid status"
      });
    }

    const result = db.prepare(`
      UPDATE rental_requests
      SET status = ?
      WHERE id = ?
    `).run(status, req.params.id);

    if (!result.changes) {
      return res.status(404).json({
        error: "Request not found"
      });
    }

    res.json({
      message: "Rental request updated"
    });
  });

  router.get("/service-areas", (req, res) => {
    const areas = db.prepare(`
      SELECT * FROM service_areas
      ORDER BY city, pin_code
    `).all();

    res.json({ areas });
  });

  router.post("/service-areas", (req, res) => {
    const { city, pinCode } = req.body || {};

    if (
      typeof city !== "string" ||
      !city.trim() ||
      city.length > 100 ||
      typeof pinCode !== "string" ||
      !/^\d{6}$/.test(pinCode)
    ) {
      return res.status(400).json({
        error: "Invalid service area"
      });
    }

    try {
      const id = randomUUID();

      db.prepare(`
        INSERT INTO service_areas (
          id, city, pin_code
        )
        VALUES (?, ?, ?)
      `).run(id, city.trim(), pinCode);

      res.status(201).json({ id });
    } catch (error) {
      if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
        return res.status(409).json({
          error: "Service area already exists"
        });
      }

      throw error;
    }
  });

  router.delete("/service-areas/:id", (req, res) => {
    const result = db.prepare(`
      DELETE FROM service_areas
      WHERE id = ?
    `).run(req.params.id);

    if (!result.changes) {
      return res.status(404).json({
        error: "Service area not found"
      });
    }

    res.json({
      message: "Service area removed"
    });
  });

  router.get("/reports", (req, res) => {
    const totalStock = db.prepare(`
      SELECT COALESCE(SUM(stock), 0) AS n
      FROM products
      WHERE active = 1
    `).get().n;

    const rentedUnits = db.prepare(`
      SELECT COALESCE(SUM(oi.quantity), 0) AS n
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE o.status = 'Active'
    `).get().n;

    const revenue = db.prepare(`
      SELECT COALESCE(SUM(monthly_total), 0) AS n
      FROM orders
      WHERE status = 'Active'
    `).get().n;

    res.json({
      activeUnits: rentedUnits,
      totalUnits: totalStock,
      utilizationPercent: totalStock
        ? Math.round((rentedUnits / totalStock) * 1000) / 10
        : 0,
      monthlyRecurringRevenue: revenue
    });
  });

  return router;
};