import { prisma } from "../lib/prisma";
import { Prisma } from "@prisma/client";

export async function getUserCertificates(userId: string) {
    const certificates = await prisma.certificate.findMany({
        where: {
            userId,
        },
        include: {
            course: {
                select: {
                    title: true,
                },
            },
        },
        orderBy: {
            issuedAt: "desc",
        },
    });

    return certificates.map((certificate) => ({
        id: certificate.id,
        courseName: certificate.course.title,
        dateEarned: certificate.issuedAt.toISOString(),
    }));
}
export async function issueCertificate(
    userId: string,
    courseId: string
) {
    const where = {
        userId_courseId: {
            userId,
            courseId,
        },
    };

    const existing = await prisma.certificate.findUnique({
        where,
    });

    if (existing) {
        return existing;
    }

    try {
        return await prisma.certificate.create({
            data: {
                userId,
                courseId,
            },
        });
    } catch (error) {
        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            const certificate = await prisma.certificate.findUnique({
                where,
            });

            if (certificate) {
                return certificate;
            }
        }

        throw error;
    }
}