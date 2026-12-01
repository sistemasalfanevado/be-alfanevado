import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import {
    CURRENCY,
    DOCUMENT_CATEGORY,
    INSTALLMENT_STATUS,
    PROJECT_NO_SALES,
    TRANSACTION_TYPE,
    TRANSACTION_NATURE,
} from 'src/shared/constants/app.constants';

export interface GlobalPortfoliosProjectsFilter {
    startDate?: string;
    endDate?: string;
    /** Fecha de referencia para calcular demoras y cuotas vencidas vs. pendientes (ISO / YYYY-MM-DD) */
    asOfDate?: string;
    companyId?: string;
    projectId?: string;
    currencyId?: string;
    /** IDs de proyectos que el frontend solicita omitir */
    excludedProjectIds?: string[];
    /** Tolerancia máxima en USD para considerar una cuota PARCIAL como PAGADA (ej. 5) */
    partialToleranceUsd?: number;
}

interface InstallmentStatsAcc {
    paidCount: number;
    pendingCount: number;
    overdueCount: number;
    overdueAmountUsd: number;
    pendingAmountUsd: number;
    paidAmountUsd: number;
    totalDelayDays: number;
    maxDelayDays: number;
}

export type InstallmentBucket = 'overdue' | 'pending' | 'paid';

export interface GlobalInstallmentsDetailFilter extends GlobalPortfoliosProjectsFilter {
    /** Filtra qué grupo de cuotas se quiere inspeccionar */
    statusBucket: InstallmentBucket;
}

export interface InstallmentDetailItem {
    installmentId: string;
    installmentNumber: number;
    statusBucket: InstallmentBucket;
    rawStatusId: string;
    companyId: string;
    companyName: string;
    projectId: string;
    projectName: string;
    documentId: string;
    documentCode: string;
    partyId: string | null;
    partyName: string;
    lotCode: string;
    lotName: string;
    dueDate: string;
    delayDays: number;
    totalAmountUsd: number;
    paidAmountUsd: number;
    remainingAmountUsd: number;
    countedAsPaidByTolerance: boolean;
}



@Injectable()
export class ZentraGlobalViewService {
    private readonly defaultExcludedProjectIds = new Set<string>(
        Object.values(PROJECT_NO_SALES),
    );

    constructor(private readonly prisma: PrismaService) { }

    async getLatestExchangeRate(): Promise<number> {
        const latest = await this.prisma.zentraExchangeRate.findFirst({
            where: { deletedAt: null },
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        });

        const rate = latest ? Number(latest.sellRate) : 1;
        return rate > 0 ? rate : 1;
    }

    private toDollars(
        amount: unknown,
        currencyId: string | null | undefined,
        exchangeRate: number,
    ): number {
        const numeric = Number(amount ?? 0);
        if (Number.isNaN(numeric)) return 0;

        if (currencyId === CURRENCY.DOLARES) {
            return numeric;
        }

        return exchangeRate > 0 ? numeric / exchangeRate : 0;
    }

    private resolveReferenceDate(asOfDate?: string): Date {
        const base = asOfDate ? new Date(asOfDate) : new Date();
        if (Number.isNaN(base.getTime())) {
            return new Date();
        }
        return base;
    }

    private resolveToleranceUsd(partialToleranceUsd?: number): number {
        if (typeof partialToleranceUsd !== 'number' || Number.isNaN(partialToleranceUsd)) {
            return 0;
        }
        return Math.max(0, partialToleranceUsd);
    }

    private diffDays(laterDate: Date, earlierDate: Date): number {
        const msPerDay = 1000 * 60 * 60 * 24;
        const utcLater = Date.UTC(
            laterDate.getUTCFullYear(),
            laterDate.getUTCMonth(),
            laterDate.getUTCDate(),
        );
        const utcEarlier = Date.UTC(
            earlierDate.getUTCFullYear(),
            earlierDate.getUTCMonth(),
            earlierDate.getUTCDate(),
        );
        return Math.max(0, Math.floor((utcLater - utcEarlier) / msPerDay));
    }

    private createEmptyInstallmentStats(): InstallmentStatsAcc {
        return {
            paidCount: 0,
            pendingCount: 0,
            overdueCount: 0,
            overdueAmountUsd: 0,
            pendingAmountUsd: 0,
            paidAmountUsd: 0,
            totalDelayDays: 0,
            maxDelayDays: 0,
        };
    }

    private finalizeInstallmentStats(acc: InstallmentStatsAcc) {
        return {
            paidCount: acc.paidCount,
            pendingCount: acc.pendingCount,
            overdueCount: acc.overdueCount,
            totalInstallments: acc.paidCount + acc.pendingCount + acc.overdueCount,
            paidAmountUsd: this.round2(acc.paidAmountUsd),
            pendingAmountUsd: this.round2(acc.pendingAmountUsd),
            overdueAmountUsd: this.round2(acc.overdueAmountUsd),
            avgDelayDays:
                acc.overdueCount > 0 ? this.round2(acc.totalDelayDays / acc.overdueCount) : 0,
            maxDelayDays: acc.maxDelayDays,
        };
    }

    async getPortfoliosAndProjectsSummary(filters: GlobalPortfoliosProjectsFilter = {}) {
        const exchangeRate = await this.getLatestExchangeRate();
        const referenceDate = this.resolveReferenceDate(filters.asOfDate);
        const toleranceUsd = this.resolveToleranceUsd(filters.partialToleranceUsd);

        const excludedSet = new Set<string>([
            ...this.defaultExcludedProjectIds,
            ...(filters.excludedProjectIds ?? []),
        ]);
        if (filters.projectId) {
            excludedSet.delete(filters.projectId);
        }

        const dateFilter: { gte?: Date; lte?: Date } = {};
        if (filters.startDate) {
            dateFilter.gte = new Date(filters.startDate);
        }
        if (filters.endDate) {
            dateFilter.lte = new Date(filters.endDate);
        }

        const documents = await this.prisma.zentraDocument.findMany({
            where: {
                deletedAt: null,
                transactionTypeId: TRANSACTION_TYPE.ENTRY,
                documentCategoryId: DOCUMENT_CATEGORY.CRONOGRAMA,
                scheduledIncomeDocuments: {
                    some: {
                        deletedAt: null,
                        transactionNatureId: TRANSACTION_NATURE.VENTA,
                    },
                },
                ...(filters.currencyId ? { currencyId: filters.currencyId } : {}),
                ...(filters.startDate || filters.endDate ? { documentDate: dateFilter } : {}),
                budgetItem: {
                    definition: {
                        project: {
                            deletedAt: null,
                            ...(filters.projectId ? { id: filters.projectId } : {}),
                            ...(filters.companyId ? { companyId: filters.companyId } : {}),
                            company: {
                                deletedAt: null,
                            },
                        },
                    },
                },
            },
            include: {
                currency: true,
                party: true,
                budgetItem: {
                    include: {
                        definition: {
                            include: {
                                project: {
                                    include: {
                                        company: true,
                                    },
                                },
                            },
                        },
                    },
                },
                scheduledIncomeDocuments: {
                    where: {
                        deletedAt: null,
                        transactionNatureId: TRANSACTION_NATURE.VENTA,
                    },
                    include: {
                        lot: true,
                        saleType: true,
                        installments: {
                            where: { deletedAt: null },
                        },
                    },
                },
            },
        });

        const companyMap = new Map<
            string,
            {
                companyId: string;
                companyName: string;
                amountUsd: number;
                clientIds: Set<string>;
                soldLotsCount: number;
                projectNames: Set<string>;
                installments: InstallmentStatsAcc;
            }
        >();

        const projectMap = new Map<
            string,
            {
                projectId: string;
                projectName: string;
                companyId: string;
                companyName: string;
                amountUsd: number;
                clientIds: Set<string>;
                soldLotsCount: number;
                installments: InstallmentStatsAcc;
            }
        >();

        const globalClientIds = new Set<string>();
        const globalInstallments = this.createEmptyInstallmentStats();
        let globalAmountUsd = 0;
        let globalSoldLots = 0;

        for (const doc of documents) {
            const project = doc.budgetItem?.definition?.project;
            const company = project?.company;

            if (!project || !company) continue;
            if (excludedSet.has(project.id)) continue;

            const amountUsd = this.toDollars(doc.amountToPay, doc.currencyId, exchangeRate);
            const sched = doc.scheduledIncomeDocuments?.[0];
            const hasLot = Boolean(sched?.lotId);

            globalAmountUsd += amountUsd;
            if (hasLot) globalSoldLots += 1;
            if (doc.partyId) globalClientIds.add(doc.partyId);

            if (!companyMap.has(company.id)) {
                companyMap.set(company.id, {
                    companyId: company.id,
                    companyName: company.name,
                    amountUsd: 0,
                    clientIds: new Set<string>(),
                    soldLotsCount: 0,
                    projectNames: new Set<string>(),
                    installments: this.createEmptyInstallmentStats(),
                });
            }
            const compEntry = companyMap.get(company.id)!;
            compEntry.amountUsd += amountUsd;
            if (hasLot) compEntry.soldLotsCount += 1;
            if (doc.partyId) compEntry.clientIds.add(doc.partyId);
            compEntry.projectNames.add(project.name);

            if (!projectMap.has(project.id)) {
                projectMap.set(project.id, {
                    projectId: project.id,
                    projectName: project.name,
                    companyId: company.id,
                    companyName: company.name,
                    amountUsd: 0,
                    clientIds: new Set<string>(),
                    soldLotsCount: 0,
                    installments: this.createEmptyInstallmentStats(),
                });
            }
            const projEntry = projectMap.get(project.id)!;
            projEntry.amountUsd += amountUsd;
            if (hasLot) projEntry.soldLotsCount += 1;
            if (doc.partyId) projEntry.clientIds.add(doc.partyId);

            // Procesar cuotas (installments) del documento de ingreso programado
            const installments = sched?.installments ?? [];
            for (const inst of installments) {
                const instTotalUsd = this.toDollars(inst.totalAmount, inst.currencyId, exchangeRate);
                const instPaidUsd = this.toDollars(inst.paidAmount, inst.currencyId, exchangeRate);
                const remainingUsd = Math.max(0, instTotalUsd - instPaidUsd);

                const isExplicitPaid = inst.installmentStatusId === INSTALLMENT_STATUS.PAGADO;
                const isPartialWithinTolerance =
                    inst.installmentStatusId === INSTALLMENT_STATUS.PARCIAL &&
                    remainingUsd <= toleranceUsd;

                const isPaid = isExplicitPaid || isPartialWithinTolerance || remainingUsd <= 0.0001;

                if (isPaid) {
                    const paidValue = instPaidUsd > 0 ? instPaidUsd : instTotalUsd;
                    globalInstallments.paidCount += 1;
                    globalInstallments.paidAmountUsd += paidValue;

                    compEntry.installments.paidCount += 1;
                    compEntry.installments.paidAmountUsd += paidValue;

                    projEntry.installments.paidCount += 1;
                    projEntry.installments.paidAmountUsd += paidValue;
                    continue;
                }

                const dueDate = new Date(inst.dueDate);
                const isOverdue = dueDate.getTime() < referenceDate.getTime();

                if (isOverdue) {
                    const delayDays = this.diffDays(referenceDate, dueDate);

                    globalInstallments.overdueCount += 1;
                    globalInstallments.overdueAmountUsd += remainingUsd;
                    globalInstallments.totalDelayDays += delayDays;
                    if (delayDays > globalInstallments.maxDelayDays) {
                        globalInstallments.maxDelayDays = delayDays;
                    }

                    compEntry.installments.overdueCount += 1;
                    compEntry.installments.overdueAmountUsd += remainingUsd;
                    compEntry.installments.totalDelayDays += delayDays;
                    if (delayDays > compEntry.installments.maxDelayDays) {
                        compEntry.installments.maxDelayDays = delayDays;
                    }

                    projEntry.installments.overdueCount += 1;
                    projEntry.installments.overdueAmountUsd += remainingUsd;
                    projEntry.installments.totalDelayDays += delayDays;
                    if (delayDays > projEntry.installments.maxDelayDays) {
                        projEntry.installments.maxDelayDays = delayDays;
                    }
                } else {
                    globalInstallments.pendingCount += 1;
                    globalInstallments.pendingAmountUsd += remainingUsd;

                    compEntry.installments.pendingCount += 1;
                    compEntry.installments.pendingAmountUsd += remainingUsd;

                    projEntry.installments.pendingCount += 1;
                    projEntry.installments.pendingAmountUsd += remainingUsd;
                }
            }
        }

        const totalClientsGlobal = globalClientIds.size;

        const companies = Array.from(companyMap.values()).map((c) => {
            const clientsCount = c.clientIds.size;
            return {
                companyId: c.companyId,
                companyName: c.companyName,
                amountUsd: this.round2(c.amountUsd),
                clientsCount,
                soldLotsCount: c.soldLotsCount,
                averageTicketUsd: clientsCount > 0 ? this.round2(c.amountUsd / clientsCount) : 0,
                amountSharePct:
                    globalAmountUsd > 0 ? this.round2((c.amountUsd / globalAmountUsd) * 100) : 0,
                clientsSharePct:
                    totalClientsGlobal > 0 ? this.round2((clientsCount / totalClientsGlobal) * 100) : 0,
                projectsGrouped: Array.from(c.projectNames),
                installments: this.finalizeInstallmentStats(c.installments),
            };
        });

        const companyTotalsMap = new Map<string, number>();
        for (const c of companies) {
            companyTotalsMap.set(c.companyId, c.amountUsd);
        }

        const projects = Array.from(projectMap.values()).map((p) => {
            const clientsCount = p.clientIds.size;
            const companyTotal = companyTotalsMap.get(p.companyId) ?? 0;
            return {
                projectId: p.projectId,
                projectName: p.projectName,
                companyId: p.companyId,
                companyName: p.companyName,
                amountUsd: this.round2(p.amountUsd),
                clientsCount,
                soldLotsCount: p.soldLotsCount,
                averageTicketUsd: clientsCount > 0 ? this.round2(p.amountUsd / clientsCount) : 0,
                companySharePct:
                    companyTotal > 0 ? this.round2((p.amountUsd / companyTotal) * 100) : 0,
                installments: this.finalizeInstallmentStats(p.installments),
            };
        });

        return {
            exchangeRate: this.round4(exchangeRate),
            asOfDate: referenceDate.toISOString(),
            partialToleranceUsd: this.round2(toleranceUsd),
            totals: {
                amountUsd: this.round2(globalAmountUsd),
                clientsCount: totalClientsGlobal,
                soldLotsCount: globalSoldLots,
                averageTicketUsd:
                    totalClientsGlobal > 0 ? this.round2(globalAmountUsd / totalClientsGlobal) : 0,
                installments: this.finalizeInstallmentStats(globalInstallments),
            },
            companies,
            projects,
        };
    }

    private round2(value: number): number {
        return Math.round(value * 100) / 100;
    }

    private round4(value: number): number {
        return Math.round(value * 10000) / 10000;
    }


    async getInstallmentsDetail(filters: GlobalInstallmentsDetailFilter) {
        const exchangeRate = await this.getLatestExchangeRate();
        const referenceDate = this.resolveReferenceDate(filters.asOfDate);
        const toleranceUsd = this.resolveToleranceUsd(filters.partialToleranceUsd);

        const excludedSet = new Set<string>([
            ...this.defaultExcludedProjectIds,
            ...(filters.excludedProjectIds ?? []),
        ]);
        if (filters.projectId) {
            excludedSet.delete(filters.projectId);
        }

        const dateFilter: { gte?: Date; lte?: Date } = {};
        if (filters.startDate) {
            dateFilter.gte = new Date(filters.startDate);
        }
        if (filters.endDate) {
            dateFilter.lte = new Date(filters.endDate);
        }

        const documents = await this.prisma.zentraDocument.findMany({
            where: {
                deletedAt: null,
                transactionTypeId: TRANSACTION_TYPE.ENTRY,
                documentCategoryId: DOCUMENT_CATEGORY.CRONOGRAMA,
                scheduledIncomeDocuments: {
                    some: {
                        deletedAt: null,
                        transactionNatureId: TRANSACTION_NATURE.VENTA,
                    },
                },
                ...(filters.currencyId ? { currencyId: filters.currencyId } : {}),
                ...(filters.startDate || filters.endDate ? { documentDate: dateFilter } : {}),
                budgetItem: {
                    definition: {
                        project: {
                            deletedAt: null,
                            ...(filters.projectId ? { id: filters.projectId } : {}),
                            ...(filters.companyId ? { companyId: filters.companyId } : {}),
                            company: {
                                deletedAt: null,
                            },
                        },
                    },
                },
            },
            include: {
                party: true,
                budgetItem: {
                    include: {
                        definition: {
                            include: {
                                project: {
                                    include: {
                                        company: true,
                                    },
                                },
                            },
                        },
                    },
                },
                scheduledIncomeDocuments: {
                    where: {
                        deletedAt: null,
                        transactionNatureId: TRANSACTION_NATURE.VENTA,
                    },
                    include: {
                        lot: true,
                        installments: {
                            where: { deletedAt: null },
                            orderBy: [{ dueDate: 'asc' }, { letra: 'asc' }],
                        },
                    },
                },
            },
        });

        const items: InstallmentDetailItem[] = [];

        for (const doc of documents) {
            const project = doc.budgetItem?.definition?.project;
            const company = project?.company;
            if (!project || !company) continue;
            if (excludedSet.has(project.id)) continue;

            const sched = doc.scheduledIncomeDocuments?.[0];
            if (!sched) continue;

            for (const inst of sched.installments ?? []) {
                const instTotalUsd = this.toDollars(inst.totalAmount, inst.currencyId, exchangeRate);
                const instPaidUsd = this.toDollars(inst.paidAmount, inst.currencyId, exchangeRate);
                const remainingUsd = Math.max(0, instTotalUsd - instPaidUsd);

                const isExplicitPaid = inst.installmentStatusId === INSTALLMENT_STATUS.PAGADO;
                const isPartialWithinTolerance =
                    inst.installmentStatusId === INSTALLMENT_STATUS.PARCIAL &&
                    remainingUsd <= toleranceUsd;
                const isPaid = isExplicitPaid || isPartialWithinTolerance || remainingUsd <= 0.0001;

                let bucket: InstallmentBucket;
                let delayDays = 0;

                if (isPaid) {
                    bucket = 'paid';
                } else {
                    const dueDate = new Date(inst.dueDate);
                    if (dueDate.getTime() < referenceDate.getTime()) {
                        bucket = 'overdue';
                        delayDays = this.diffDays(referenceDate, dueDate);
                    } else {
                        bucket = 'pending';
                    }
                }

                if (bucket !== filters.statusBucket) continue;

                items.push({
                    installmentId: inst.id,
                    installmentNumber: inst.letra,
                    statusBucket: bucket,
                    rawStatusId: inst.installmentStatusId,
                    companyId: company.id,
                    companyName: company.name,
                    projectId: project.id,
                    projectName: project.name,
                    documentId: doc.id,
                    documentCode: doc.code,
                    partyId: doc.partyId ?? null,
                    partyName: doc.party?.name ?? 'Sin cliente',
                    lotCode: sched.lot?.code ?? '',
                    lotName: sched.lot?.name ?? 'Sin lote',
                    dueDate: new Date(inst.dueDate).toISOString(),
                    delayDays,
                    totalAmountUsd: this.round2(instTotalUsd),
                    paidAmountUsd: this.round2(instPaidUsd),
                    remainingAmountUsd: this.round2(remainingUsd),
                    countedAsPaidByTolerance: isPartialWithinTolerance && !isExplicitPaid,
                });
            }
        }

        if (filters.statusBucket === 'overdue') {
            items.sort((a, b) => b.delayDays - a.delayDays);
        }

        return {
            statusBucket: filters.statusBucket,
            exchangeRate: this.round4(exchangeRate),
            asOfDate: referenceDate.toISOString(),
            count: items.length,
            totals: {
                totalAmountUsd: this.round2(items.reduce((acc, i) => acc + i.totalAmountUsd, 0)),
                paidAmountUsd: this.round2(items.reduce((acc, i) => acc + i.paidAmountUsd, 0)),
                remainingAmountUsd: this.round2(items.reduce((acc, i) => acc + i.remainingAmountUsd, 0)),
            },
            items,
        };
    }


}