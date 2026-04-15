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
        });

        const data = schema.parse(req.body);

        // ⛔ GUARD: Admin Regional DILARANG men-set status LIVE atau COMPLETED
        // Hanya Admin Pusat yang bisa mengaktifkan event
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

    // APPROVE PARTICIPANT PAYMENT
    app.post("/participant/:id/approve", { preHandler: [authenticate] }, async (req, reply) => {
        const { id } = req.params as { id: string };
        const participant = await prisma.eventParticipant.findUnique({ where: { id } });
        if(!participant) return reply.status(404).send({ message: "Not found" });
        
        return await prisma.eventParticipant.update({
            where: { id },
            data: { paymentStatus: "paid", attendanceStatus: "registered" }
        });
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

