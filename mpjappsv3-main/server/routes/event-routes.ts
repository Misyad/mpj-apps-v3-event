import { FastifyInstance } from "fastify";
import { AppRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../prisma";
import { authenticate } from "../auth-guard";

async function assertRegional(userId: string) {
    const profile = await prisma.profile.findUnique({
        where: { id: userId },
        select: { role: true, regionId: true },
    });

    if (!profile || profile.role !== AppRole.admin_regional || !profile.regionId) {
        const error = new Error("Forbidden");
        Object.assign(error, { statusCode: 403 });
        throw error;
    }

    return profile.regionId;
}

export async function eventRoutes(app: FastifyInstance) {
    // CREATE EVENT
    app.post("/", { preHandler: [authenticate] }, async (req, reply) => {
        const schema = z.object({
            name: z.string(),
            description: z.string().optional(),
            category: z.string().default("Non-Kelas"),
            isOpenForPublic: z.boolean().default(true),
            isPaid: z.boolean().default(false),
            date: z.coerce.date(),
            location: z.string().optional(),
            locationLink: z.string().optional(),
            narasumber: z.string().optional(),
            status: z.string().default("DRAFT"),
            priceNiam: z.coerce.number().default(0),
            pricePublic: z.coerce.number().default(0),
            posterUrl: z.string().optional(),
            rekeningUtama: z.string().optional(),
            gdriveLpj: z.string().optional(),
            // Payment method
            paymentMethod: z.enum(["manual", "gateway"]).default("manual"),
            gatewayProvider: z.string().optional(),
            gatewayConfig: z.any().optional(),
        });

        const data = schema.parse(req.body);
        const event = await prisma.event.create({ data });
        return event;
    });

    // PUT (UPDATE) EVENT
    app.put("/:id", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        const payload = req.user as { sub: string; role: string };

        const schema = z.object({
            name: z.string().optional(),
            description: z.string().optional(),
            category: z.string().optional(),
            isOpenForPublic: z.boolean().optional(),
            isPaid: z.boolean().optional(),
            date: z.coerce.date().optional(),
            location: z.string().optional(),
            locationLink: z.string().optional(),
            narasumber: z.string().optional(),
            status: z.string().optional(),
            priceNiam: z.coerce.number().optional(),
            pricePublic: z.coerce.number().optional(),
            posterUrl: z.string().optional(),
            rekeningUtama: z.string().optional(),
            gdriveLpj: z.string().optional(),
            // Payment method
            paymentMethod: z.enum(["manual", "gateway"]).optional(),
            gatewayProvider: z.string().optional().nullable(),
            gatewayConfig: z.any().optional().nullable(),
        });

        const data = schema.parse(req.body);

        // ⛔ GUARD: Admin Regional DILARANG men-set status LIVE atau COMPLETED
        const PROTECTED_STATUSES = ["LIVE", "COMPLETED", "APPROVED"];
        if (data.status && PROTECTED_STATUSES.includes(data.status.toUpperCase())) {
            if (payload.role !== AppRole.admin_pusat) {
                return reply.status(403).send({
                    message: "Hanya Admin Pusat yang dapat mengubah status Event ke LIVE/APPROVED/COMPLETED."
                });
            }
        }

        return await prisma.event.update({ where: { id }, data });
    });

    // ENDPOINT KHUSUS: Admin Regional mengajukan event ke Pusat (status -> PENDING)
    app.post("/:id/ajukan", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        return await prisma.event.update({
            where: { id },
            data: { status: "PENDING" },
        });
    });

    // ENDPOINT KHUSUS: Admin Pusat Approve event (status -> LIVE)
    app.post("/:id/approve", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        const payload = req.user as { sub: string; role: string };

        if (payload.role !== AppRole.admin_pusat) {
            return reply.status(403).send({ message: "Hanya Admin Pusat yang dapat meng-approve event." });
        }

        return await prisma.event.update({
            where: { id },
            data: { status: "LIVE" },
        });
    });

    // ENDPOINT KHUSUS: Admin Pusat Reject / kembalikan ke DRAFT
    app.post("/:id/reject", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        const payload = req.user as { sub: string; role: string };

        if (payload.role !== AppRole.admin_pusat) {
            return reply.status(403).send({ message: "Hanya Admin Pusat yang dapat menolak event." });
        }

        return await prisma.event.update({
            where: { id },
            data: { status: "DRAFT" },
        });
    });

    // GET SINGLE EVENT DETAIL (WITH TABS DATA)
    app.get("/:id", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        const event = await prisma.event.findUnique({
            where: { id },
            include: {
                committees: {
                    include: { user: { select: { name: true, email: true, whatsapp: true } } }
                },
                vouchers: true,
                participants: {
                    include: {
                        guest: true,
                        crew: { include: { profile: true } }
                    }
                }
            }
        });
        if(!event) return reply.status(404).send({ message: "Not found" });
        return event;
    });

    // APPROVE PARTICIPANT PAYMENT (Manual TF)
    app.post("/participant/:id/approve", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        const participant = await prisma.eventParticipant.findUnique({ where: { id } });
        if(!participant) return reply.status(404).send({ message: "Not found" });
        
        return await prisma.eventParticipant.update({
            where: { id },
            data: { paymentStatus: "paid", attendanceStatus: "registered" }
        });
    });

    // GENERATE UNIQUE PAYMENT CODE (Manual TF)
    // Dipanggil saat peserta daftar event berbayar dengan metode manual
    app.post("/:eventId/generate-payment-code", { preHandler: [authenticate] }, async (req, reply) => {
        const { eventId } = req.params as { eventId: string };
        const { participantId, baseAmount } = req.body as { participantId: string; baseAmount: number };

        // Ambil semua unique amount yang sudah dipakai di event ini
        const existing = await prisma.eventParticipant.findMany({
            where: { eventId, uniqueAmount: { not: null } },
            select: { uniqueAmount: true },
        });
        const usedAmounts = new Set(existing.map(p => p.uniqueAmount));

        // Generate kode 3 digit unik (100-999)
        let code: number;
        let attempts = 0;
        do {
            code = Math.floor(Math.random() * 900) + 100;
            attempts++;
            if (attempts > 200) return reply.status(500).send({ message: "Tidak dapat generate kode unik. Coba lagi." });
        } while (usedAmounts.has(baseAmount + code));

        const uniqueAmount = baseAmount + code;

        await prisma.eventParticipant.update({
            where: { id: participantId },
            data: { uniqueAmount, paymentStatus: "unpaid" },
        });

        return { uniqueAmount, uniqueCode: code, baseAmount };
    });

    // CREATE MIDTRANS GATEWAY TRANSACTION
    app.post("/:eventId/payment/create", { preHandler: [authenticate] }, async (req, reply) => {
        const { eventId } = req.params as { eventId: string };
        const { participantId, amount, name, email } = req.body as {
            participantId: string; amount: number; name: string; email: string;
        };

        const event = await prisma.event.findUnique({ where: { id: eventId } });
        if (!event) return reply.status(404).send({ message: "Event tidak ditemukan" });
        if (event.paymentMethod !== "gateway") {
            return reply.status(400).send({ message: "Event ini tidak menggunakan Payment Gateway" });
        }

        const cfg = event.gatewayConfig as { serverKey?: string; isSandbox?: boolean } | null;
        if (!cfg?.serverKey) {
            return reply.status(400).send({ message: "Server Key Gateway belum dikonfigurasi" });
        }

        const baseUrl = cfg.isSandbox
            ? "https://app.sandbox.midtrans.com/snap/v1/transactions"
            : "https://app.midtrans.com/snap/v1/transactions";

        const orderId = `EVT-${eventId.slice(0,8)}-${participantId.slice(0,8)}-${Date.now()}`;

        const midtransRes = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Basic ${Buffer.from(cfg.serverKey + ":").toString("base64")}`,
            },
            body: JSON.stringify({
                transaction_details: { order_id: orderId, gross_amount: amount },
                customer_details: { first_name: name, email },
            }),
        });

        if (!midtransRes.ok) {
            const err = await midtransRes.json();
            return reply.status(502).send({ message: "Midtrans error", detail: err });
        }

        const { token: snapToken, redirect_url } = await midtransRes.json();

        // Simpan order_id ke participant agar bisa dicocokkan di webhook
        await prisma.eventParticipant.update({
            where: { id: participantId },
            data: { uniqueAmount: amount, paymentStatus: "unpaid" },
        });

        return { snapToken, redirect_url, orderId };
    });

    // MIDTRANS WEBHOOK NOTIFICATION (auto update status)
    app.post("/payment/notification", async (req, reply) => {
        const body = req.body as {
            order_id: string;
            transaction_status: string;
            fraud_status?: string;
        };

        const { order_id, transaction_status, fraud_status } = body;
        const isSuccess =
            (transaction_status === "capture" && fraud_status === "accept") ||
            transaction_status === "settlement";

        if (isSuccess) {
            // order_id format: EVT-{eventId8}-{participantId8}-{timestamp}
            const parts = order_id.split("-");
            // Cari participant berdasarkan prefix ID
            if (parts.length >= 3) {
                const participantPrefix = parts[2];
                const participant = await prisma.eventParticipant.findFirst({
                    where: { id: { startsWith: participantPrefix } },
                });
                if (participant) {
                    await prisma.eventParticipant.update({
                        where: { id: participant.id },
                        data: { paymentStatus: "paid", attendanceStatus: "registered" },
                    });
                }
            }
        }

        return reply.status(200).send({ status: "ok" });
    });

    // ASSIGN COMMITTEE
    app.post("/:id/committee", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        const schema = z.object({ userId: z.string() });
        const { userId } = schema.parse(req.body);
        return await prisma.eventCommittee.create({
            data: { eventId: id, userId }
        });
    });

    // GENERATE VOUCHER
    app.post("/:id/vouchers", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        const schema = z.object({ code: z.string(), discountPercent: z.number().default(100) });
        const data = schema.parse(req.body);
        return await prisma.eventVoucher.create({
            data: { eventId: id, ...data }
        });
    });

    // LIST EVENTS
    app.get("/", { preHandler: [authenticate] }, async (req, reply) => {
        const events = await prisma.event.findMany({
            orderBy: { date: "desc" },
        });
        return events;
    });

    // GET EVENT REPORTS (With Region Info)
    app.get("/:id/reports", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };

        const event = await prisma.event.findUnique({
            where: { id },
        });

        if (!event) return reply.status(404).send({ message: "Event not found" });

        // Get all regions to verify which ones have submitted
        const regions = await prisma.region.findMany({
            orderBy: { name: "asc" },
            include: {
                _count: {
                    select: { cities: true }
                }
            }
        });

        // Get existing reports
        const reports = await prisma.eventReport.findMany({
            where: { eventId: id },
        });

        // Combine data
        const result = regions.map((region) => {
            const report = reports.find((r) => r.regionId === region.id);
            return {
                regionId: region.id,
                regionName: region.name,
                status: report ? "Submitted" : "Pending",
                report: report || null,
            };
        });

        return { event, reports: result };
    });

    // SUBMIT REPORT (For seed/testing or regional admin later)
    app.post("/:id/report", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        const schema = z.object({
            regionId: z.string(),
            participationCount: z.number(),
            notes: z.string().optional(),
            photoUrl: z.string().optional(),
        });

        const data = schema.parse(req.body);

        const existingReport = await prisma.eventReport.findFirst({
            where: { eventId: id, regionId: data.regionId },
        });

        if (existingReport) {
            return await prisma.eventReport.update({
                where: { id: existingReport.id },
                data: {
                    participationCount: data.participationCount,
                    notes: data.notes,
                    photoUrl: data.photoUrl,
                    submittedAt: new Date(),
                },
            });
        } else {
            return await prisma.eventReport.create({
                data: {
                    eventId: id,
                    regionId: data.regionId,
                    participationCount: data.participationCount,
                    notes: data.notes,
                    photoUrl: data.photoUrl,
                },
            });
        }
    });

    // ══════════════════════════════════════════════
    // REGIONAL EVENT ENDPOINTS
    // ══════════════════════════════════════════════

    // LIST EVENTS (for regional dashboard)
    app.get("/regional", { preHandler: [authenticate] }, async (req) => {
        const payload = req.user as { sub: string };
        const regionId = await assertRegional(payload.sub);

        const events = await prisma.event.findMany({
            orderBy: { date: "desc" },
            include: {
                report: {
                    where: { regionId },
                    select: {
                        id: true,
                        participationCount: true,
                        notes: true,
                        submittedAt: true,
                    },
                },
                _count: {
                    select: { report: true },
                },
            },
        });

        return {
            events: events.map((e) => ({
                id: e.id,
                name: e.name,
                description: e.description,
                date: e.date,
                location: e.location,
                status: e.status,
                created_at: e.createdAt,
                report_count: e._count.report,
                my_report: e.report[0] ?? null,
            })),
        };
    });

    // CREATE EVENT (from regional)
    app.post("/regional", { preHandler: [authenticate] }, async (req) => {
        const payload = req.user as { sub: string };
        await assertRegional(payload.sub);

        const schema = z.object({
            name: z.string().min(1),
            description: z.string().optional(),
            date: z.coerce.date(),
            location: z.string().optional(),
        });

        const data = schema.parse(req.body);
        const event = await prisma.event.create({
            data: {
                name: data.name,
                description: data.description,
                date: data.date,
                location: data.location,
                status: "upcoming",
            },
        });

        return { success: true, event };
    });

    // UPDATE EVENT (from regional)
    app.put("/regional/:id", { preHandler: [authenticate] }, async (req, reply) => {
        const payload = req.user as { sub: string };
        await assertRegional(payload.sub);
        const params = req.params as { id?: string };
        if (!params.id) return reply.status(400).send({ message: "ID tidak valid" });

        const schema = z.object({
            name: z.string().min(1).optional(),
            description: z.string().optional(),
            date: z.coerce.date().optional(),
            location: z.string().optional(),
            status: z.string().optional(),
        });

        const data = schema.parse(req.body);
        const event = await prisma.event.update({
            where: { id: params.id },
            data,
        });

        return { success: true, event };
    });

    // SUBMIT REPORT (from regional)
    app.post("/regional/:id/report", { preHandler: [authenticate] }, async (req, reply) => {
        const payload = req.user as { sub: string };
        const regionId = await assertRegional(payload.sub);
        const params = req.params as { id?: string };
        if (!params.id) return reply.status(400).send({ message: "ID tidak valid" });

        const schema = z.object({
            participationCount: z.number().int().min(0),
            notes: z.string().optional(),
        });

        const data = schema.parse(req.body);

        const existingReport = await prisma.eventReport.findFirst({
            where: { eventId: params.id, regionId },
        });

        if (existingReport) {
            const report = await prisma.eventReport.update({
                where: { id: existingReport.id },
                data: {
                    participationCount: data.participationCount,
                    notes: data.notes,
                    submittedAt: new Date(),
                },
            });
            return { success: true, report };
        } else {
            const report = await prisma.eventReport.create({
                data: {
                    eventId: params.id,
                    regionId,
                    participationCount: data.participationCount,
                    notes: data.notes,
                },
            });
            return { success: true, report };
        }
    });
}

