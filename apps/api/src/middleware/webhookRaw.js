import express from "express"

export const webhookRaw = express.raw({ type: "application/json", limit: "5mb" })
