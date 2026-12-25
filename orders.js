"use strict";

const express = require("express");
const { randomUUID } = require("node:crypto");

module.exports = (db, auth) => {
  const router = express.Router();

  const getOrderDetails = (order) => ({
    ...order,
    items: db.prepare(`
      SELECT
        product_id AS productId,
        product_name AS name,
        monthly_rent AS monthlyRent,
        deposit,
        quantity,
        tenure
      FROM order_items
      WHERE order_id = ?
    `).all(order.id)
  });

  router.get("/", auth.requireAuth, (req, res) => {
    const orders = db.prepare(`
      SELECT * FROM orders
      WHERE user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id);

    res.json({
      orders: orders.map(getOrderDetails)
    });
  });

  router.get("/:id", auth.requireAuth, (req, res) => {
    const order = db.prepare(`
      SELECT * FROM orders
      WHERE id = ? AND user_id = ?
    `).get(req.params.id, req.user.id);

    if (!order) {
      return res.status(404).json({
        error: "Order not found"
      });
    }

    res.json({
      order: getOrderDetails(order)
    });
  });

  router.post("/", auth.requireAuth, (req, res) => {
    const {
      items,
      customerName,
      phone,
      address,
      city,
      pinCode,
      deliveryDate,
      deliverySlot,
      notes = ""
    } = req.body || {};

    if (
      !Array.isArray(items) ||
      items.length < 1 ||
      items.length > 20 ||
      ![
        customerName,
        phone,
        address,
        city,
        pinCode,
        deliveryDate,
        deliverySlot
      ].every(
        (value) => typeof value === "string" && value.trim()
      ) ||
      customerName.length > 100 ||
      address.length > 500 ||
      !/^\d{6}$/.test(pinCode) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate) ||
      !["morning", "afternoon", "evening"].includes(
        deliverySlot
      ) ||
      typeof notes !== "string" ||
      notes.length > 1000
    ) {
      return res.status(400).json({
        error: "Invalid checkout details"
      });
    }

    const today = new Date().toISOString().slice(0, 10);

    if (deliveryDate < today) {
      return res.status(400).json({
        error: "Delivery date cannot be in the past"
      });
    }

    const parsedDate = new Date(
      `${deliveryDate}T00:00:00Z`
    );

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== deliveryDate
    ) {
      return res.status(400).json({
        error: "Invalid delivery date"
      });
    }

    const serviceArea = db.prepare(`
      SELECT 1 FROM service_areas
      WHERE lower(city) = lower(?)
      AND pin_code = ?
    `).get(city.trim(), pinCode);

    if (!serviceArea) {
      return res.status(400).json({
        error: "Delivery not available in this area"
      });
    }

    try {
      const createOrder = db.transaction(() => {
        let monthlyTotal = 0;
        let depositTotal = 0;

        const orderLines = [];
        const quantities = new Map();

        for (const item of items) {
          if (
            !item ||
            typeof item.productId !== "string" ||
            !Number.isSafeInteger(item.quantity) ||
            item.quantity < 1 ||
            item.quantity > 10 ||
            !Number.isSafeInteger(item.tenure)
          ) {
            throw new Error("Invalid cart item");
          }

          const product = db.prepare(`
            SELECT * FROM products
            WHERE id = ? AND active = 1
          `).get(item.productId);

          if (
            !product ||
            !JSON.parse(product.tenures).includes(item.tenure)
          ) {
            throw new Error("Invalid product or tenure");
          }

          quantities.set(
            product.id,
            (quantities.get(product.id) || 0) + item.quantity
          );

          orderLines.push({
            product,
            quantity: item.quantity,
            tenure: item.tenure
          });

          monthlyTotal +=
            product.monthly_rent * item.quantity;

          depositTotal +=
            product.deposit * item.quantity;
        }

        for (const [productId, quantity] of quantities) {
          const product = db.prepare(`
            SELECT stock FROM products WHERE id = ?
          `).get(productId);

          const reserved = db.prepare(`
            SELECT COALESCE(SUM(oi.quantity), 0) AS total
            FROM order_items oi
            JOIN orders o ON o.id = oi.order_id
            WHERE oi.product_id = ?
            AND o.status IN ('Pending', 'Active')
          `).get(productId).total;

          if (quantity > product.stock - reserved) {
            throw new Error("Insufficient inventory");
          }
        }

        const orderId = randomUUID();

        db.prepare(`
          INSERT INTO orders (
            id, user_id, monthly_total, deposit_total,
            customer_name, phone, address, city, pin_code,
            delivery_date, delivery_slot, notes
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          orderId,
          req.user.id,
          monthlyTotal,
          depositTotal,
          customerName.trim(),
          phone,
          address.trim(),
          city.trim(),
          pinCode,
          deliveryDate,
          deliverySlot,
          notes
        );

        const insertItem = db.prepare(`
          INSERT INTO order_items (
            id, order_id, product_id, product_name,
            monthly_rent, deposit, quantity, tenure
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const line of orderLines) {
          insertItem.run(
            randomUUID(),
            orderId,
            line.product.id,
            line.product.name,
            line.product.monthly_rent,
            line.product.deposit,
            line.quantity,
            line.tenure
          );
        }

        return {
          id: orderId,
          monthlyTotal,
          depositTotal,
          status: "Pending"
        };
      });

      const order = createOrder();

      res.status(201).json({ order });
    } catch (error) {
      if (
        [
          "Invalid cart item",
          "Invalid product or tenure",
          "Insufficient inventory"
        ].includes(error.message)
      ) {
        return res.status(400).json({
          error: error.message
        });
      }

      throw error;
    }
  });

  return router;
};