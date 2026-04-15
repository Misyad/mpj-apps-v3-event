import { FastifyInstance } from "fastify";
import { z } from "zod";
import * as crypto from "crypto";
import { prisma } from "../prisma";
import { authenticate } from "../auth-guard";

export async function eventRegistrationRoutes(app: FastifyInstance) {
    // PUBLIC: Mendaftar ke event
    app.post("/:eventId/register", async (req, reply) => {
        const { eventId } = req.params as { eventId: string };
        const schema = z.object({
            name: z.string(),
            email: z.string().email(),
            phone: z.string(),
        });
        const data = schema.parse(req.body);

        const qrCodeHash = crypto.randomUUID();

        const registrant = await prisma.eventRegistrant.create({
            data: {
                eventId,
                name: data.name,
                email: data.email,
                phone: data.phone,
                status: "unpaid",
                qrCodeHash,
            }
        });

        const transaction = await prisma.eventTransaction.create({
            data: {
                registrantId: registrant.id,
                amount: 50000, // Data mockup, aslinya disesuaikan dari pricing event
                status: "pending_payment"
            }
        });

        return { success: true, registrant, transaction };
    });

    // PUBLIC: Webhook Mockup untuk Payment (Midtrans/Xendit)
    app.post("/webhook/payment", async (req, reply) => {
        const schema = z.object({
            transactionId: z.string(),
            status: z.enum(["success", "failed"]),
        });
        const data = schema.parse(req.body);

        const transaction = await prisma.eventTransaction.findUnique({ where: { id: data.transactionId } });
        if (!transaction) return reply.status(404).send({ message: "Transaction not found" });

        if (data.status === "success") {
            await prisma.$transaction([
                prisma.eventTransaction.update({
                    where: { id: transaction.id },
                    data: { status: "verified" }
                }),
                prisma.eventRegistrant.update({
                    where: { id: transaction.registrantId },
                    data: { status: "paid" }
                })
            ]);

            // MOCKUP WA GATEWAY NOTIFICATION
            app.log.info(`[WA Mock] Mengirim QR Code tiket untuk Registrant ID ${transaction.registrantId} via WhatsApp API...`);
        }

        return { success: true };
    });

    // PROTECTED: Check-in (Scan QR) - Untuk admin / checker
    app.post("/check-in", { preHandler: [authenticate] }, async (req, reply) => {
        const schema = z.object({
            qrCodeHash: z.string(),
        });
        const data = schema.parse(req.body);

        const registrant = await prisma.eventRegistrant.findUnique({
            where: { qrCodeHash: data.qrCodeHash },
            include: { event: true }
        });

        if (!registrant) return reply.status(404).send({ message: "Tiket tidak valid / tidak ditemukan" });

        if (registrant.status !== "paid") {
            return reply.status(400).send({ message: "Tiket belum lunas!" });
        }

        if (registrant.checkInAt) {
            return reply.status(400).send({ message: "Tiket ini SUDAH check-in sebelumnya!" });
        }

        await prisma.eventRegistrant.update({
            where: { id: registrant.id },
            data: { checkInAt: new Date() }
        });

        return { success: true, message: "Check-in berhasil!", registrant };
    });

    // PROTECTED: List Registrants
    app.get("/:eventId/registrants", { preHandler: [authenticate] }, async (req, reply) => {
        const { eventId } = req.params as { eventId: string };
        const registrants = await prisma.eventRegistrant.findMany({
            where: { eventId },
            include: { transactions: true }
        });
        return { registrants };
    });
}
