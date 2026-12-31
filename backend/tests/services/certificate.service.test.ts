import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

vi.mock("../../src/lib/prisma", () => ({
    prisma: {
        certificate: {
            findUnique: vi.fn(),
            create: vi.fn(),
        },
    },
}));

import { prisma } from "../../src/lib/prisma";
import { issueCertificate } from "../../src/services/certificate.service";

const testCertificate = {
    id: "cert-1",
    userId: "user-1",
    courseId: "html",
    issuedAt: new Date("2026-12-31"),
    verificationCode: "verify-123",
};

beforeEach(() => {
    vi.resetAllMocks();
});

describe("issueCertificate", () => {
    it("creates a certificate when none exists", async () => {
        vi.mocked(prisma.certificate.findUnique).mockResolvedValue(null);

        vi.mocked(prisma.certificate.create).mockResolvedValue(
            testCertificate
        );

        const result = await issueCertificate("user-1", "html");

        expect(result).toEqual(testCertificate);

        expect(prisma.certificate.findUnique).toHaveBeenCalledWith({
            where: {
                userId_courseId: {
                    userId: "user-1",
                    courseId: "html",
                },
            },
        });

        expect(prisma.certificate.create).toHaveBeenCalledWith({
            data: {
                userId: "user-1",
                courseId: "html",
            },
        });
    });

    it("returns an existing certificate without creating another", async () => {
        vi.mocked(prisma.certificate.findUnique).mockResolvedValue(
            testCertificate
        );

        const result = await issueCertificate("user-1", "html");

        expect(result).toEqual(testCertificate);
        expect(prisma.certificate.create).not.toHaveBeenCalled();
    });

    it("returns the existing certificate after a P2002 error", async () => {
        vi.mocked(prisma.certificate.findUnique)
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(testCertificate);

        const duplicateError = new Prisma.PrismaClientKnownRequestError(
            "Unique constraint failed",
            {
                code: "P2002",
                clientVersion: "6.19.3",
            }
        );

        vi.mocked(prisma.certificate.create).mockRejectedValue(
            duplicateError
        );

        const result = await issueCertificate("user-1", "html");

        expect(result).toEqual(testCertificate);
        expect(prisma.certificate.findUnique).toHaveBeenCalledTimes(2);
        expect(prisma.certificate.create).toHaveBeenCalledTimes(1);
    });

});