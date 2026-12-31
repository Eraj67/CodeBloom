import { prisma } from "../lib/prisma";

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
    const existing = await prisma.certificate.findUnique({
        where: {
            userId_courseId: {
                userId,
                courseId,
            },
        },
    });

    if (existing) {
        return existing;
    }

    return prisma.certificate.create({
        data: {
            userId,
            courseId,
        },
    });
}