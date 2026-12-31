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