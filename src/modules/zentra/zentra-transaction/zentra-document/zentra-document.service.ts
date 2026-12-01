import { Inject, Injectable, NotFoundException, forwardRef } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';

import { CreateZentraDocumentDto } from './dto/create-zentra-document.dto';
import { UpdateZentraDocumentDto } from './dto/update-zentra-document.dto';
import { ZentraExchangeRateService } from '../../zentra-master/zentra-exchange-rate/zentra-exchange-rate.service';
import { ZentraInstallmentService } from '../../zentra-transaction/zentra-installment/zentra-installment.service';
import { ZentraMovementService } from '../../zentra-transaction/zentra-movement/zentra-movement.service';
import { ZentraScheduledIncomeDocumentService } from '../../zentra-master/zentra-scheduled-income-document/zentra-scheduled-income-document.service';
import { ZentraScheduledDebtDocumentService } from '../../zentra-master/zentra-scheduled-debt-document/zentra-scheduled-debt-document.service';

import { ZentraAccountabilityService } from '../../zentra-transaction/zentra-accountability/zentra-accountability.service';
import { ZentraPettyCashService } from '../../zentra-transaction/zentra-petty-cash/zentra-petty-cash.service';


import {
  TRANSACTION_TYPE, CURRENCY, MOVEMENT_CATEGORY,
  BANK_ACCOUNT_HIERARCHY, EXCHANGE_RATE, DOCUMENT_ORIGIN, INSTALLMENT_STATUS, DOCUMENT_CATEGORY,
  DOCUMENT_TYPE, PAYMENT_CATEGORY, TRANSACTION_NATURE, SALE_TYPE, PARTY_DOCUMENT_HIERARCHY, PROJECT_NO_SALES
} from 'src/shared/constants/app.constants';

import * as moment from 'moment';

@Injectable()
export class ZentraDocumentService {

  constructor(private prisma: PrismaService,
    private zentraScheduledDebtDocumentService: ZentraScheduledDebtDocumentService,
    private zentraScheduledIncomeDocumentService: ZentraScheduledIncomeDocumentService,
    private zentraMovementService: ZentraMovementService,
    private zentraExchangeRateService: ZentraExchangeRateService,

    @Inject(forwardRef(() => ZentraAccountabilityService))
    private readonly zentraAccountabilityService: ZentraAccountabilityService,

    @Inject(forwardRef(() => ZentraPettyCashService))
    private readonly zentraPettyCashService: ZentraPettyCashService,

    @Inject(forwardRef(() => ZentraInstallmentService))
    private readonly zentraInstallmentService: ZentraInstallmentService,
  ) { }

  private includeRelations = {
    documentStatus: true,
    transactionType: true,
    documentType: true,
    party: true,
    budgetItem: {
      include: {
        definition: {
          include: {
            project: {
              include: {
                company: true
              }
            }
          }
        },
        currency: true
      }
    },
    currency: true,
    user: true,
    movements: true,
    documentCategory: true,
    financialNature: {
      include: {
        movementCategory: true,
      }
    },
    documentOrigin: true,
    accountability: true,
    pettyCash: true,
    documentBudgetStatus: true,
    _count: {
      select: { files: true }
    }
  };

  private includeRelationsWithBankAccount = {
    documentStatus: true,
    transactionType: true,
    documentType: true,
    documentOrigin: true,
    accountability: true,
    pettyCash: true,
    party: {
      include: {
        partyBankAccounts: {
          where: {
            deletedAt: null,
            hierarchyId: BANK_ACCOUNT_HIERARCHY.PRINCIPAL,
          },
          include: {
            bank: true,
            currency: true,
            type: true,
          },
        },
      }
    },
    budgetItem: {
      include: {
        definition: {
          include: {
            project: {
              include: {
                company: true
              }
            }
          }
        },
        currency: true
      }
    },
    currency: true,
    user: true,
    movements: true,
    documentCategory: true,
    documentBudgetStatus: true,
    financialNature: {
      include: {
        movementCategory: true,
      }
    },
    _count: {
      select: { files: true }
    }
  };

  /** Mapea un registro de Prisma a DTO */
  private mapEntityToDto(item: any) {

    const principalAccount = item.party?.partyBankAccounts?.[0] ?? null;
    const partyCurrencyId = principalAccount?.currency?.id;

    const hasFiles = (item._count?.files ?? 0) > 0;

    let fileBadgeConfig = {
      text: 'Sin Archivo',
      class: 'badge-danger'
    };

    if (hasFiles) {
      fileBadgeConfig = {
        text: 'Sustentado',
        class: 'badge-success'
      };
    }

    return {
      id: item.id,
      code: item.code,
      description: item.description,

      totalAmount: item.totalAmount,
      taxAmount: item.taxAmount,
      netAmount: item.netAmount,
      detractionRate: item.detractionRate,
      detractionAmount: item.detractionAmount,
      amountToPay: item.amountToPay,
      paidAmount: item.paidAmount,
      extra: item.extra ?? 0,

      registeredAt: moment(item.registeredAt).format('DD/MM/YYYY'),
      documentDate: moment(item.documentDate).format('DD/MM/YYYY'),
      expireDate: moment(item.expireDate).format('DD/MM/YYYY'),

      transactionTypeId: item.transactionType.id,
      transactionTypeName: item.transactionType.name,

      documentTypeId: item.documentType.id,
      documentTypeName: item.documentType.name,

      partyId: item.party.id,
      partyName: item.party.name,

      documentStatusId: item.documentStatus.id,
      documentStatusName: item.documentStatus.name,

      budgetItemId: item.budgetItem.id,
      budgetItemName: item.budgetItem
        ? `${item.budgetItem.definition.name}`
        : null,

      projectId: item.budgetItem.definition.project.id,
      projectName: item.budgetItem.definition.project
        ? `${item.budgetItem.definition.project.name}`
        : null,

      companyId: item.budgetItem.definition.project.company.id,
      companyName: item.budgetItem.definition.project.company
        ? `${item.budgetItem.definition.project.company.name}`
        : null,

      currencyId: item.currency.id,
      currencyName: item.currency.name,

      userId: item.user.id,
      userName: item.user.firstName,

      documentCategoryId: item.documentCategory?.id,
      documentCategoryName: item.documentCategory?.name,

      observation: item.observation,
      idFirebase: item.idFirebase,

      totalInflow: item.totalInflow ?? 0,
      totalOutflow: item.totalOutflow ?? 0,

      financialNatureId: item.financialNature?.id ?? null,
      financialNatureName: item.financialNature?.name ?? null,
      movementCategoryId: item.financialNature?.movementCategory?.id ?? null,
      movementCategoryName: item.financialNature?.movementCategory?.name ?? null,

      documentOriginId: item.documentOrigin?.id ?? null,

      accountabilityId: item.accountability?.id ?? null,
      accountabilityCode: item.accountability?.code ?? null,

      pettyCashId: item.pettyCash?.id ?? null,
      pettyCashCode: item.pettyCash?.code ?? 'Sin Asignación',

      partyBankAccountInfo: principalAccount
        ? `${principalAccount.bank?.name ?? '-'} | ${principalAccount.currency?.name ?? '-'} | ${principalAccount.type?.name ?? '-'} | ${principalAccount.account ?? '-'} | CCI: ${principalAccount.cci ?? '-'}`
        : '',

      partyBankAccountInfoHtml: principalAccount
        ? `
        <div style="font-size: 10px; line-height: 1.2; color: ${partyCurrencyId === CURRENCY.SOLES ? '#1E3A8A' : '#C2410C'}; min-width: 190px; font-family: 'Inter', sans-serif;">
          <div style="display: flex; align-items: center; gap: 4px; margin-bottom: 1px;">
            <span style="font-weight: 800; text-transform: uppercase; white-space: nowrap;">${principalAccount.bank?.name ?? '-'}</span>
            <span style="font-size: 9px; font-weight: 900; opacity: 0.7;">•</span>
            <span style="font-weight: 800; font-size: 9px;">${partyCurrencyId === CURRENCY.SOLES ? 'SOLES' : 'USD'}</span>
          </div>

          <div style="display: flex; gap: 4px; align-items: baseline; opacity: 0.9;">
            <span style="font-weight: 700; font-size: 9px; opacity: 0.7;">${principalAccount.type?.name}.</span>
            <span style="font-family: 'Roboto Mono', monospace; font-weight: 500; letter-spacing: -0.2px;">${principalAccount.account ?? '-'}</span>
          </div>

          <div style="font-size: 9px; opacity: 0.7; display: flex; gap: 3px;">
            <span style="font-weight: 700;">CCI:</span>
            <span style="font-family: 'Roboto Mono', monospace;">${principalAccount.cci ?? '-'}</span>
          </div>
        </div>
      `
        : '',
      partyBankAccountInfoSimpleHtml: principalAccount
        ? `
  <div style="
    display: flex;
    flex-direction: column;
    line-height: 1.3;
    color: ${partyCurrencyId === CURRENCY.SOLES ? '#1E3A8A' : '#C2410C'};
  ">
    <span style="font-weight: 600; font-size: 12px;">
      ${principalAccount.bank?.name ?? '-'}
    </span>

    <span style="
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.5px;
    ">
      ${partyCurrencyId === CURRENCY.SOLES ? 'SOLES' : 'DÓLARES'}
    </span>
  </div>
  `
        : '',

      partyBankAccountCurrency: partyCurrencyId,


      fileBadge: fileBadgeConfig,

      documentBudgetStatusId: item.documentBudgetStatus?.id ?? '',
      documentBudgetStatusName: item.documentBudgetStatus?.name ?? '',

    };
  }

  private async findManyWithMapping(where: any) {
    const results = await this.prisma.zentraDocument.findMany({
      where,
      include: this.includeRelations,
      orderBy: {
        documentDate: 'desc'
      }
    });
    return results.map(this.mapEntityToDto);
  }


  async create(createDto: CreateZentraDocumentDto): Promise<{ id: string }> {
    const {
      documentStatusId,
      transactionTypeId,
      documentTypeId,
      partyId,
      budgetItemId,
      currencyId,
      userId,
      documentCategoryId,
      registeredAt,
      documentDate,
      expireDate,
      financialNatureId,
      documentTransactionMethodId,
      accountabilityId,
      pettyCashId,
      documentOriginId,
      documentBudgetStatusId,
      ...data
    } = createDto;

    const created = await this.prisma.zentraDocument.create({
      data: {
        ...data,
        registeredAt: new Date(registeredAt),
        documentDate: new Date(documentDate),
        expireDate: new Date(expireDate),
        documentStatus: { connect: { id: documentStatusId } },
        transactionType: { connect: { id: transactionTypeId } },
        documentType: { connect: { id: documentTypeId } },
        party: { connect: { id: partyId } },
        budgetItem: { connect: { id: budgetItemId } },
        currency: { connect: { id: currencyId } },
        user: { connect: { id: userId } },
        documentCategory: { connect: { id: documentCategoryId } },
        ...(financialNatureId && {
          financialNature: { connect: { id: financialNatureId } },
        }),
        ...(documentTransactionMethodId && {
          documentTransactionMethod: { connect: { id: documentTransactionMethodId } },
        }),
        ...(accountabilityId && {
          accountability: { connect: { id: accountabilityId } },
        }),
        ...(pettyCashId && {
          pettyCash: { connect: { id: pettyCashId } },
        }),
        ...(documentOriginId && {
          documentOrigin: { connect: { id: documentOriginId } },
        }),
        ...(documentBudgetStatusId && {
          documentBudgetStatus: { connect: { id: documentBudgetStatusId } },
        }),
      },
      select: {
        id: true,
      },
    });

    return { id: created.id };
  }

  async findAll(): Promise<any[]> {
    return this.findManyWithMapping({ deletedAt: null });
  }

  async findAllByProject(projectId: string): Promise<any[]> {
    return this.findManyWithMapping({
      deletedAt: null,
      budgetItem: {
        definition: { projectId }
      }
    });
  }

  async findOne(id: string) {
    const item = await this.prisma.zentraDocument.findUnique({
      where: { id, deletedAt: null },
      include: this.includeRelations
    });
    return item ? this.mapEntityToDto(item) : null;
  }

  async update(id: string, updateDto: UpdateZentraDocumentDto): Promise<void> {
    const {
      documentStatusId,
      transactionTypeId,
      documentTypeId,
      partyId,
      budgetItemId,
      currencyId,
      userId,
      documentCategoryId,
      financialNatureId, // 👈 añadimos aquí
      expireDate,
      registeredAt,
      documentDate,
      documentBudgetStatusId,
      ...data
    } = updateDto;

    const updateData: any = { ...data };

    if (expireDate) updateData.expireDate = new Date(expireDate);
    if (registeredAt) updateData.registeredAt = new Date(registeredAt);
    if (documentDate) updateData.documentDate = new Date(documentDate);

    if (documentStatusId) updateData.documentStatus = { connect: { id: documentStatusId } };
    if (transactionTypeId) updateData.transactionType = { connect: { id: transactionTypeId } };
    if (documentTypeId) updateData.documentType = { connect: { id: documentTypeId } };
    if (partyId) updateData.party = { connect: { id: partyId } };
    if (budgetItemId) updateData.budgetItem = { connect: { id: budgetItemId } };
    if (currencyId) updateData.currency = { connect: { id: currencyId } };
    if (userId) updateData.user = { connect: { id: userId } };
    if (documentCategoryId) updateData.documentCategory = { connect: { id: documentCategoryId } };

    if (financialNatureId) {
      updateData.financialNature = { connect: { id: financialNatureId } };
    }

    if (documentBudgetStatusId) {
      updateData.documentBudgetStatus = { connect: { id: documentBudgetStatusId } };
    }

    await this.prisma.zentraDocument.update({
      where: { id },
      data: updateData,
    });
  }

  async updateSimple(id: string, updateDto: any) {
    await this.prisma.zentraDocument.update({
      where: { id },
      data: {
        ...updateDto
      },
    });

    return {
      id: id
    }
  }

  async updateBudgetItem(id: string, updateDto: any) {
    const { budgetItemId } = updateDto;

    // 1. Actualizar la partida en el Documento
    await this.prisma.zentraDocument.update({
      where: { id },
      data: { budgetItemId },
    });

    // 2. Obtener los movimientos asociados
    const movements = await this.prisma.zentraMovement.findMany({
      where: { documentId: id },
      select: { id: true }
    });

    // 3. Ejecutar la lógica de re-cálculo para cada movimiento
    for (const mvt of movements) {
      await this.zentraMovementService.updateMovementBudgetItem(
        mvt.id,
        budgetItemId
      );
    }

    return {
      id: id,
      message: 'Partida actualizada en documento y movimientos (saldos recalculados).'
    };
  }


  async updateStatusAndPaidAmount(id: string, updateDto: any) {
    return this.prisma.zentraDocument.update({
      where: { id },
      data: {
        paidAmount: updateDto.paidAmount,
        documentStatusId: updateDto.documentStatusId
      },
    });
  }

  async updateDocumentDebtInvestment(id: string, updateDto: any) {
    return this.prisma.zentraDocument.update({
      where: { id },
      data: {
        paidAmount: updateDto.paidAmount,
        totalInflow: updateDto.totalInflow,
        totalOutflow: updateDto.totalOutflow
      },
    });
  }

  async updateDocumentSale(id: string, updateDto: any) {
    return this.prisma.zentraDocument.update({
      where: { id },
      data: {
        documentStatusId: updateDto.documentStatusId,
        paidAmount: updateDto.paidAmount,
        totalInflow: updateDto.totalInflow,
        totalOutflow: updateDto.totalOutflow
      },
    });
  }

  async updateDocumentExpense(id: string, updateDto: any) {
    return this.prisma.zentraDocument.update({
      where: { id },
      data: {
        documentStatusId: updateDto.documentStatusId,
        paidAmount: updateDto.paidAmount,
        totalInflow: updateDto.totalInflow,
        totalOutflow: updateDto.totalOutflow
      },
    });
  }

  async remove(id: string) {
    return this.removeDocumentWithMovements(id)
  }

  async restore(id: string) {
    return this.prisma.zentraDocument.update({
      where: { id },
      data: { deletedAt: null }
    });
  }


  async findByFilters(filters: {
    transactionTypeId?: string,
    documentStatusId?: string;
    partyId?: string;
    documentCategoryId?: string;
    financialNatureId?: string;
    projectId?: string;
    companyId?: string;
    startDate?: string;
    endDate?: string;
    userId?: string;
    withPartyBankAccount?: boolean;
    accountabilityId?: string;
    pettyCashId?: string;
    documentTypeId?: string;
    excludeDocumentTypeId?: string[];
    currencyId?: string;
    budgetItemId?: string;
    documentBudgetStatusId?: string;
  }) {
    const { documentBudgetStatusId, budgetItemId, currencyId, documentTypeId, excludeDocumentTypeId, withPartyBankAccount, accountabilityId, pettyCashId, documentStatusId, partyId, documentCategoryId, financialNatureId, transactionTypeId, projectId, companyId, userId, startDate, endDate } = filters;

    const where: any = {
      deletedAt: null,
    };

    if (startDate || endDate) {
      where.documentDate = {};
      if (startDate) {
        where.documentDate.gte = moment(startDate).startOf('day').toDate();
      }
      if (endDate) {
        where.documentDate.lte = moment(endDate).endOf('day').toDate();
      }
    }

    if (documentStatusId && documentStatusId.trim() !== '') {
      where.documentStatus = { id: documentStatusId };
    }

    if (partyId && partyId.trim() !== '') {
      where.party = { id: partyId };
    }

    if (currencyId && currencyId.trim() !== '') {
      where.currency = { id: currencyId };
    }

    if (documentCategoryId && documentCategoryId.trim() !== '') {
      where.documentCategory = { id: documentCategoryId };
    }

    if (financialNatureId && financialNatureId.trim() !== '') {
      where.financialNature = { id: financialNatureId };
    }

    if (transactionTypeId && transactionTypeId.trim() !== '') {
      where.transactionType = { id: transactionTypeId };
    }

    if (budgetItemId && budgetItemId.trim() !== '') {
      where.budgetItem = { id: budgetItemId };
    }

    if (excludeDocumentTypeId && Array.isArray(excludeDocumentTypeId) && excludeDocumentTypeId.length > 0) {
      where.documentType = {
        id: {
          notIn: excludeDocumentTypeId
        }
      };
    }

    if (documentTypeId && documentTypeId.trim() !== '') {
      where.documentType = { id: documentTypeId };
    }

    if (accountabilityId && accountabilityId.trim() !== '') {
      where.accountability = { id: accountabilityId };
    }

    if (pettyCashId && pettyCashId.trim() !== '') {
      where.pettyCash = { id: pettyCashId };
    }

    if (documentBudgetStatusId && documentBudgetStatusId.trim() !== '') {
      where.documentBudgetStatus = { id: documentBudgetStatusId };
    }

    if (userId && userId.trim() !== '') {
      where.user = { id: userId };
    }

    if (projectId && projectId.trim() !== '') {
      where.budgetItem = {
        definition: {
          projectId: projectId,
        },
      };
    }

    if (companyId && companyId.trim() !== '') {
      where.budgetItem = {
        definition: {
          project: {
            companyId
          }
        },
      };
    }

    const results = await this.prisma.zentraDocument.findMany({
      where,
      include: withPartyBankAccount ? this.includeRelationsWithBankAccount : this.includeRelations,
      orderBy: {
        documentDate: 'desc',
      },
    });

    const docIds = results.map(r => r.id);

    const groups = await this.prisma.zentraMovement.groupBy({
      by: ['documentId', 'budgetItemId'],
      where: {
        documentId: { in: docIds },
        deletedAt: null,
      },
      _count: {
        _all: true,
      },
    });

    const mapByDoc = new Map<string, Array<{ budgetItemId: string | null, count: number }>>();

    for (const g of groups) {
      const arr = mapByDoc.get(g.documentId) ?? [];
      arr.push({ budgetItemId: g.budgetItemId ?? null, count: g._count._all });
      mapByDoc.set(g.documentId, arr);
    }

    const resultsWithConsistency = results.map(item => {
      const dto = this.mapEntityToDto(item);
      const docBudgetItemId = item.budgetItem?.id ?? null;

      const groupsForDoc = mapByDoc.get(item.id) ?? [];
      const totalMovements = groupsForDoc.reduce((sum, g) => sum + g.count, 0);
      const inconsistentMovements = groupsForDoc
        .filter(g => g.budgetItemId !== docBudgetItemId)
        .reduce((sum, g) => sum + g.count, 0);

      return {
        ...dto,
        totalMovements,
        inconsistentMovements,
        hasBudgetItemMismatch: inconsistentMovements > 0,
      };
    });

    return resultsWithConsistency;


  }

  async findByFiltersComplete(filters: {
    //companyId?: string;
    startDate?: string;
    endDate?: string;
    userId?: string;
  }) {
    const { userId, startDate, endDate } = filters;

    const where: any = {
      deletedAt: null,
    };

    if (startDate || endDate) {
      where.documentDate = {};
      if (startDate) {
        where.documentDate.gte = moment(startDate).startOf('day').toDate();
      }
      if (endDate) {
        where.documentDate.lte = moment(endDate).endOf('day').toDate();
      }
    }

    if (userId && userId.trim() !== '') {
      where.user = { id: userId };
    }

    /*
    if (companyId && companyId.trim() !== '') {
      where.budgetItem = {
        definition: {
          project: {
            companyId
          }
        },
      };
    }
    */

    const results = await this.prisma.zentraDocument.findMany({
      where,
      include: this.includeRelations,
      orderBy: {
        documentDate: 'desc',
      },
    });


    return results.map(item => {
      const dto = this.mapEntityToDto(item);
      return {
        ...dto,
      };
    });

  }

  async createDocument(dataDocument: any) {

    const created = await this.prisma.zentraDocument.create({
      data: {
        code: dataDocument.code,
        description: dataDocument.description,
        totalAmount: dataDocument.totalAmount,
        taxAmount: dataDocument.taxAmount,
        netAmount: dataDocument.netAmount,
        detractionRate: dataDocument.detractionRate,
        detractionAmount: dataDocument.detractionAmount,
        amountToPay: dataDocument.amountToPay,
        paidAmount: dataDocument.paidAmount,
        extra: dataDocument.extra ?? 0,
        observation: dataDocument.observation,
        idFirebase: dataDocument.idFirebase,
        hasMovements: dataDocument.hasMovements ?? false,

        registeredAt: new Date(dataDocument.registeredAt),
        documentDate: new Date(dataDocument.documentDate),
        expireDate: new Date(dataDocument.expireDate),

        documentStatus: { connect: { id: dataDocument.documentStatusId } },
        transactionType: { connect: { id: dataDocument.transactionTypeId } },
        documentType: { connect: { id: dataDocument.documentTypeId } },
        party: { connect: { id: dataDocument.partyId } },
        budgetItem: { connect: { id: dataDocument.budgetItemId } },
        currency: { connect: { id: dataDocument.currencyId } },
        user: { connect: { id: dataDocument.userId } },
        documentCategory: { connect: { id: dataDocument.documentCategoryId } },

        ...(dataDocument.financialNatureId && {
          financialNature: { connect: { id: dataDocument.financialNatureId } },
        }),
        ...(dataDocument.documentTransactionMethodId && {
          documentTransactionMethod: { connect: { id: dataDocument.documentTransactionMethodId } },
        }),
        ...(dataDocument.accountabilityId && {
          accountability: { connect: { id: dataDocument.accountabilityId } },
        }),
        ...(dataDocument.pettyCashId && {
          pettyCash: { connect: { id: dataDocument.pettyCashId } },
        }),
        ...(dataDocument.documentOriginId && {
          documentOrigin: { connect: { id: dataDocument.documentOriginId } },
        }),
        ...(dataDocument.documentBudgetStatusId && {
          documentBudgetStatus: { connect: { id: dataDocument.documentBudgetStatusId } },
        }),


      },
      select: { id: true, code: true }, // 👈 solo traemos el id
    });

    return created; // devuelve { id: string }
  }

  private async createMovement(data: {
    code: string;
    description: string;
    documentId: string;
    amount: number;
    transactionTypeId: string;
    movementCategoryId: string;
    budgetItemId: string;
    bankAccountId: string;
    movementStatusId: string;
    date: string;
    idFirebase: string;
    fromTelecredito?: boolean;
  }) {
    return this.zentraMovementService.create({
      code: data.code,
      description: data.description,
      documentId: data.documentId,
      amount: data.amount,
      transactionTypeId: data.transactionTypeId,
      movementCategoryId: data.movementCategoryId,
      budgetItemId: data.budgetItemId,
      bankAccountId: data.bankAccountId,
      movementStatusId: data.movementStatusId,
      autorizeDate: data.date,
      generateDate: data.date,
      paymentDate: data.date,
      idFirebase: !data.idFirebase ? '' : data.idFirebase,
      fromTelecredito: data.fromTelecredito ?? false,
    });
  }

  private async removeDocumentWithMovements(documentId: string) {
    // 1. Buscar el documento con sus movimientos
    const documentData = await this.prisma.zentraDocument.findUnique({
      where: { id: documentId },
      include: { movements: true },
    });

    if (!documentData) {
      throw new Error("Documento no encontrado");
    }

    // 2. Marcar el documento como eliminado
    await this.prisma.zentraDocument.update({
      where: { id: documentId },
      data: { deletedAt: new Date() },
    });


    // 3. Revisar el accountability

    if (documentData?.documentOriginId === DOCUMENT_ORIGIN.RENDICION_CUENTAS) {
      // Si existe debo de actualizar la rendicion de cuentas
      await this.zentraAccountabilityService.updataAccountabilityData(documentData);
    }

    // 4. Revisar el petty cash

    if (documentData?.documentOriginId === DOCUMENT_ORIGIN.CAJA_CHICA && documentData.pettyCashId) {
      // Si existe debo de actualizar la rendicion de cuentas
      await this.zentraPettyCashService.updataPettyCashData(documentData);
    }

    // 5. Eliminar movimientos relacionados
    for (const movement of documentData.movements) {
      try {
        await this.zentraMovementService.remove(movement.id);
      } catch (error) {
        console.error(`Error al eliminar movimiento ${movement.id}:`, error);
      }
    }

    return { message: "Documento y movimientos eliminados correctamente" };
  }

  private async removeDocumentWithScheduledIncome(id: string) {

    const document = await this.prisma.zentraDocument.findMany({
      where: { id },
      include: {
        scheduledIncomeDocuments: {
          include: {
            installments: true
          }
        }
      },
    });

    if (document.length === 0) throw new Error("Documento no encontrado");

    // Remueveb los installments con sus movimientos
    for (let itemDocument of document) {
      for (let itemScheduledIncomeDocuments of itemDocument.scheduledIncomeDocuments) {
        for (let itemInstallment of itemScheduledIncomeDocuments.installments) {
          await this.zentraInstallmentService.remove(itemInstallment.id)
        }
      }
    }

    // Remuven los schedule income document
    for (let itemDocument of document) {
      for (let itemScheduledIncomeDocuments of itemDocument.scheduledIncomeDocuments) {
        await this.zentraScheduledIncomeDocumentService.remove(itemScheduledIncomeDocuments.id);
      }
    }

    await this.prisma.zentraDocument.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { message: "Documento y schedule incomes delete" };

  }

  private async removeDocumentWithScheduledDebt(id: string) {

    const document = await this.prisma.zentraDocument.findMany({
      where: { id },
      include: {
        scheduledDebtDocuments: {
          include: {
            installments: true
          }
        }
      },
    });

    if (document.length === 0) throw new Error("Documento no encontrado");

    // Remueveb los installments con sus movimientos
    for (let itemDocument of document) {
      for (let itemScheduledDebtDocuments of itemDocument.scheduledDebtDocuments) {
        for (let itemInstallment of itemScheduledDebtDocuments.installments) {
          await this.zentraInstallmentService.remove(itemInstallment.id)
        }
      }
    }

    // Remuven los schedule income document
    for (let itemDocument of document) {
      for (let itemScheduledDebtDocuments of itemDocument.scheduledDebtDocuments) {
        await this.zentraScheduledDebtDocumentService.remove(itemScheduledDebtDocuments.id);
      }
    }

    await this.prisma.zentraDocument.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { message: "Documento y schedule debt delete" };

  }

  private buildDocumentFilters(filters: {
    companyId?: string;
    projectId?: string;
    partyId?: string;
    documentCategoryId?: string;
    documentStatusId?: string;
    startDate?: string;
    endDate?: string;
    budgetItemId?: string;
  }) {
    const where: any = { deletedAt: null };

    if (filters.startDate || filters.endDate) {
      where.documentDate = {};
      if (filters.startDate) {
        where.documentDate.gte = moment(filters.startDate).startOf("day").toDate();
      }
      if (filters.endDate) {
        where.documentDate.lte = moment(filters.endDate).endOf("day").toDate();
      }
    }

    if (filters.documentStatusId?.trim()) {
      where.documentStatusId = filters.documentStatusId;
    }

    if (filters.partyId?.trim()) {
      where.partyId = filters.partyId;
    }

    if (filters.documentCategoryId?.trim()) {
      where.documentCategoryId = filters.documentCategoryId;
    }

    if (filters.budgetItemId?.trim()) {
      where.budgetItemId = filters.budgetItemId;
    }

    if (filters.projectId?.trim()) {
      where.budgetItem = {
        definition: {
          projectId: filters.projectId,
        },
      };
    }

    if (filters.projectId?.trim()) {
      where.budgetItem = {
        definition: {
          projectId: filters.projectId,
        },
      };
    }

    if (filters.companyId?.trim()) {
      where.budgetItem = {
        definition: {
          project: {
            companyId: filters.companyId,
          }
        },
      };
    }

    return where;
  }

  private async getBankAccountCurrency(bankAccountId: string) {
    const account = await this.prisma.zentraBankAccount.findUnique({
      where: { id: bankAccountId },
      select: { currencyId: true },
    });

    if (!account) {
      throw new Error("Cuenta bancaria no encontrada");
    }

    return account.currencyId;
  }

  // Exchange Rate

  async updateExchangeRate(id: string, updateData: any) {

    await this.prisma.zentraDocument.update({
      where: { id },
      data: {
        code: updateData.code,
        description: updateData.description,
        registeredAt: updateData.registeredAt,
        documentDate: updateData.documentDate,
        expireDate: updateData.expireDate,
        observation: updateData.observation,

        party: updateData.partyId
          ? { connect: { id: updateData.partyId } }
          : undefined,

        documentTransactionMethod: updateData.documentTransactionMethodId
          ? { connect: { id: updateData.documentTransactionMethodId } }
          : undefined,

        documentType: updateData.documentTypeId
          ? { connect: { id: updateData.documentTypeId } }
          : undefined,
      },
    });

    const movements = await this.prisma.zentraMovement.findMany({
      where: { documentId: id, deletedAt: null },
    });

    await Promise.all(
      movements.map(movement =>
        this.zentraMovementService.updateSimple(movement.id, {
          code: updateData.code,
        })
      )
    );

    return {
      id,
      updated: true,
    };
  }

  async createExchangeRate(dataDocument: any) {

    const document = await this.createDocument(dataDocument);

    await this.createMovement({
      code: document.code,
      description: EXCHANGE_RATE.SALIDA,
      documentId: document.id,
      amount: dataDocument.amountOrigin,
      transactionTypeId: dataDocument.transactionTypeOrigin,
      movementCategoryId: dataDocument.movementCategoryId,
      budgetItemId: dataDocument.budgetItemId,
      bankAccountId: dataDocument.backAccountOriginId,
      movementStatusId: dataDocument.movementStatusId,
      date: dataDocument.documentDate,
      idFirebase: !dataDocument.idFirebase ? '' : dataDocument.idFirebase,
      fromTelecredito: dataDocument.fromTelecredito ?? false,
    });

    await this.createMovement({
      code: document.code,
      description: EXCHANGE_RATE.ENTRADA,
      documentId: document.id,
      amount: dataDocument.amountDestiny,
      transactionTypeId: dataDocument.transactionTypeDestiny,
      movementCategoryId: dataDocument.movementCategoryId,
      budgetItemId: dataDocument.budgetItemId,
      bankAccountId: dataDocument.backAccountDestinyId,
      movementStatusId: dataDocument.movementStatusId,
      date: dataDocument.documentDate,
      idFirebase: !dataDocument.idFirebase ? '' : dataDocument.idFirebase,
      fromTelecredito: dataDocument.fromTelecredito ?? false,
    });

    if (Number(dataDocument.transferFee) > 0) {
      await this.createMovement({
        code: document.code,
        description: EXCHANGE_RATE.COMISION,
        documentId: document.id,
        amount: dataDocument.transferFee,
        transactionTypeId: dataDocument.transactionTypeOrigin,
        movementCategoryId: MOVEMENT_CATEGORY.RENTABILIDAD,
        budgetItemId: dataDocument.budgetItemId,
        bankAccountId: dataDocument.backAccountOriginId,
        movementStatusId: dataDocument.movementStatusId,
        date: dataDocument.documentDate,
        idFirebase: !dataDocument.idFirebase ? '' : dataDocument.idFirebase,
        fromTelecredito: dataDocument.fromTelecredito ?? false,
      });
    }

    return { message: 'Exchange rate creado correctamente' };
  }

  async removeExchangeRate(id: string) {
    return this.removeDocumentWithMovements(id);
  }

  async findByFiltersExchangeRate(filters: {
    partyId?: string;
    documentCategoryId?: string;
    startDate?: string;
    endDate?: string;
    projectId?: string;
  }) {
    const where = this.buildDocumentFilters(filters);

    const results = await this.prisma.zentraDocument.findMany({
      where,
      orderBy: { documentDate: 'desc' },
      select: {
        id: true,
        code: true,
        description: true,
        documentType: true,
        documentDate: true,
        idFirebase: true,
        party: { select: { name: true, id: true } },
        documentTransactionMethod: true,
        observation: true,
        movements: {
          where: { deletedAt: null },
          select: {
            amount: true,
            transactionTypeId: true,
            description: true,
            bankAccount: {
              select: {
                bank: { select: { name: true } },
                currency: { select: { id: true, name: true } },
                id: true
              },
            },
          },
        },
      },
    });

    return results.map((doc) => {
      const originMovement = doc.movements.find(
        (m) =>
          m.transactionTypeId === TRANSACTION_TYPE.EXIT &&
          m.description === EXCHANGE_RATE.SALIDA
      );
      const destinyMovement = doc.movements.find((m) => m.transactionTypeId === TRANSACTION_TYPE.ENTRY);
      const transferFeeMovement = doc.movements.find((m) => m.description === EXCHANGE_RATE.COMISION);

      return {
        id: doc.id,
        documentDate: moment(doc.documentDate).format("DD/MM/YYYY"),
        partyId: doc.party?.id ?? null,
        partyName: doc.party?.name ?? null,

        backAccountOriginId: originMovement ? originMovement.bankAccount.id : '',
        originBankAccount: originMovement
          ? `${originMovement.bankAccount.bank.name} ${originMovement.bankAccount.currency.name}`
          : null,
        currencyOriginId: originMovement?.bankAccount?.currency?.id,
        currencyOriginName: originMovement?.bankAccount?.currency?.name,

        backAccountDestinyId: destinyMovement ? destinyMovement.bankAccount.id : '',
        destinyBankAccount: destinyMovement
          ? `${destinyMovement.bankAccount.bank.name} ${destinyMovement.bankAccount.currency.name}`
          : null,
        currencyDestinyId: destinyMovement?.bankAccount?.currency?.id,
        currencyDestinyName: destinyMovement?.bankAccount?.currency?.name,

        amountOrigin: originMovement?.amount ?? null,
        amountDestiny: destinyMovement?.amount ?? null,
        transferFee: transferFeeMovement?.amount ?? 0,

        documentTransactionMethodId: doc.documentTransactionMethod?.id ?? '',
        documentTransactionMethodName: doc.documentTransactionMethod?.name ?? '',
        observation: doc.observation,
        idFirebase: doc.idFirebase,
        code: doc.code,
        description: doc.description,
        documentTypeName: doc.documentType.name,
      };
    });
  }

  // Financial Expense

  async createFinancialExpense(dataDocument: any) {

    const document = await this.createDocument(dataDocument);

    await this.createMovement({
      code: dataDocument.codeMovement ?? dataDocument.code,
      description: dataDocument.description,
      documentId: document.id,
      amount: dataDocument.amountOrigin,
      transactionTypeId: dataDocument.transactionTypeId,
      movementCategoryId: dataDocument.movementCategoryId,
      budgetItemId: dataDocument.budgetItemId,
      bankAccountId: dataDocument.backAccountOriginId,
      movementStatusId: dataDocument.movementStatusId,
      date: dataDocument.documentDate,
      idFirebase: dataDocument.idFirebase,
      fromTelecredito: dataDocument.fromTelecredito ?? false,
    });

    return { message: 'Gasto financiero creado correctamente' };
  }

  async removeFinancialExpense(id: string) {
    return this.removeDocumentWithMovements(id);
  }

  async findByFiltersFinancialExpense(filters: {
    projectId?: string;
    documentCategoryId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const where = this.buildDocumentFilters(filters);

    const results = await this.prisma.zentraDocument.findMany({
      where,
      orderBy: { documentDate: 'desc' },
      select: {
        id: true,
        party: true,
        documentType: true,
        movements: {
          where: { deletedAt: null },
          select: {
            id: true,
            amount: true,
            code: true,
            paymentDate: true,
            description: true,
            budgetItem: {
              select: {
                id: true,
              }
            },
            transactionType: {
              select: {
                id: true,
                name: true
              }
            },
            bankAccount: {
              select: {
                id: true,
                bank: { select: { name: true } },
                currency: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    return results
      .filter((doc) => doc.movements.length > 0)
      .map((doc) => {
        const mov = doc.movements[0];
        return {
          id: doc.id,
          documentDate: moment(mov.paymentDate).format("DD/MM/YYYY"),
          description: mov.description ?? null,
          bankAccount: `${mov.bankAccount.bank.name} ${mov.bankAccount.currency.name}`,
          typeTransaction: mov.transactionType.name,
          amountOrigin: mov.amount,
          movementId: mov.id,
          backAccountOriginId: mov.bankAccount.id,
          transactionTypeId: mov.transactionType.id,
          budgetItemId: mov.budgetItem.id,
          codeMovement: mov.code,
          documentTypeName: doc.documentType.name,
          partyName: doc.party.name,
        };
      });
  }

  async updateFinancialExpense(id: string, updateData: any) {

    // 1. Actualizar documento principal
    await this.prisma.zentraDocument.update({
      where: { id },
      data: {
        code: updateData.code,
        description: updateData.description,
        budgetItemId: updateData.budgetItemId,
        documentTypeId: updateData.documentTypeId,
      },
    });

    // 2. Buscar el movimiento asociado
    const movement = await this.prisma.zentraMovement.findFirst({
      where: { documentId: id, deletedAt: null },
    });

    // 3. Si existe movimiento, actualizarlo
    if (movement) {
      await this.zentraMovementService.update(movement.id, {
        amount: updateData.amountOrigin,
        autorizeDate: updateData.documentDate,
        generateDate: updateData.documentDate,
        paymentDate: updateData.documentDate,
        code: updateData.codeMovement,
        description: updateData.description,
        idFirebase: !movement.idFirebase ? '' : movement.idFirebase,
        documentId: !movement.documentId ? '' : movement.documentId,
        transactionTypeId: updateData.transactionTypeId,
        bankAccountId: updateData.backAccountOriginId,
        budgetItemId: updateData.budgetItemId,
        movementCategoryId: movement.movementCategoryId,
        movementStatusId: movement.movementStatusId,
      });
    }

    // 4. Retornar algo (si quieres)
    return {
      id,
      updated: true,
    };
  }


  // Not Identified

  async createNotIdentified(dataDocument: any) {

    const document = await this.createDocument(dataDocument);

    await this.createMovement({
      code: dataDocument.codeMovement,
      description: dataDocument.description,
      documentId: document.id,
      amount: dataDocument.amountOrigin,
      transactionTypeId: dataDocument.transactionTypeId,
      movementCategoryId: dataDocument.movementCategoryId,
      budgetItemId: dataDocument.budgetItemId,
      bankAccountId: dataDocument.backAccountOriginId,
      movementStatusId: dataDocument.movementStatusId,
      date: dataDocument.documentDate,
      idFirebase: dataDocument.idFirebase,
      fromTelecredito: dataDocument.fromTelecredito ?? false,
    });

    return { message: 'Documento no identificado creado correctamente' };
  }

  async removeNotIdentified(id: string) {
    return this.removeDocumentWithMovements(id);
  }

  async findByFiltersNotIdentified(filters: {
    projectId?: string;
    documentCategoryId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const where = this.buildDocumentFilters(filters);

    const results = await this.prisma.zentraDocument.findMany({
      where,
      orderBy: { documentDate: 'desc' },
      select: {
        id: true,
        party: true,
        documentType: true,
        movements: {
          where: { deletedAt: null },
          select: {
            id: true,
            amount: true,
            code: true,
            paymentDate: true,
            description: true,
            budgetItem: {
              select: {
                id: true,
              }
            },
            transactionType: {
              select: {
                id: true,
                name: true
              }
            },
            bankAccount: {
              select: {
                id: true,
                bank: { select: { name: true } },
                currency: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    return results
      .filter((doc) => doc.movements.length > 0)
      .map((doc) => {
        const mov = doc.movements[0];
        return {
          id: doc.id,
          documentDate: moment(mov.paymentDate).format("DD/MM/YYYY"),
          description: mov.description ?? null,
          bankAccount: `${mov.bankAccount.bank.name} ${mov.bankAccount.currency.name}`,
          typeTransaction: mov.transactionType.name,
          amountOrigin: mov.amount,
          movementId: mov.id,
          backAccountOriginId: mov.bankAccount.id,
          transactionTypeId: mov.transactionType.id,
          budgetItemId: mov.budgetItem.id,
          codeMovement: mov.code,
          documentTypeName: doc.documentType.name,
          partyName: doc.party.name,
        };
      });
  }

  async updateNotIdentified(id: string, updateData: any) {

    // 1. Actualizar documento principal
    await this.prisma.zentraDocument.update({
      where: { id },
      data: {
        code: updateData.code,
        description: updateData.description,
        budgetItemId: updateData.budgetItemId,
        documentTypeId: updateData.documentTypeId,
      },
    });

    // 2. Buscar el movimiento asociado
    const movement = await this.prisma.zentraMovement.findFirst({
      where: { documentId: id, deletedAt: null },
    });

    // 3. Si existe movimiento, actualizarlo
    if (movement) {
      await this.zentraMovementService.update(movement.id, {
        amount: updateData.amountOrigin,
        autorizeDate: updateData.documentDate,
        generateDate: updateData.documentDate,
        paymentDate: updateData.documentDate,
        code: updateData.codeMovement,
        description: updateData.description,
        idFirebase: !movement.idFirebase ? '' : movement.idFirebase,
        documentId: !movement.documentId ? '' : movement.documentId,
        transactionTypeId: updateData.transactionTypeId,
        bankAccountId: updateData.backAccountOriginId,
        budgetItemId: updateData.budgetItemId,
        movementCategoryId: movement.movementCategoryId,
        movementStatusId: movement.movementStatusId,
      });
    }

    // 4. Retornar algo (si quieres)
    return {
      id,
      updated: true,
    };
  }

  // Reversal

  async createReversal(dataDocument: any) {

    const document = await this.createDocument(dataDocument);

    await this.createMovement({
      code: dataDocument.codeMovement,
      description: dataDocument.description,
      documentId: document.id,
      amount: dataDocument.amountOrigin,
      transactionTypeId: dataDocument.transactionTypeId,
      movementCategoryId: dataDocument.movementCategoryId,
      budgetItemId: dataDocument.budgetItemId,
      bankAccountId: dataDocument.backAccountOriginId,
      movementStatusId: dataDocument.movementStatusId,
      date: dataDocument.documentDate,
      idFirebase: dataDocument.idFirebase,
      fromTelecredito: dataDocument.fromTelecredito ?? false,
    });

    return { message: 'Extorno creado correctamente' };
  }

  async removeReversal(id: string) {
    return this.removeDocumentWithMovements(id);
  }

  async findByFiltersReversal(filters: {
    projectId?: string;
    documentCategoryId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const where = this.buildDocumentFilters(filters);

    const results = await this.prisma.zentraDocument.findMany({
      where,
      orderBy: { documentDate: 'desc' },
      select: {
        id: true,
        party: true,
        documentType: true,
        movements: {
          where: { deletedAt: null },
          select: {
            id: true,
            amount: true,
            code: true,
            paymentDate: true,
            description: true,
            budgetItem: {
              select: {
                id: true,
              }
            },
            transactionType: {
              select: {
                id: true,
                name: true
              }
            },
            bankAccount: {
              select: {
                id: true,
                bank: { select: { name: true } },
                currency: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    return results
      .filter((doc) => doc.movements.length > 0)
      .map((doc) => {
        const mov = doc.movements[0];
        return {
          id: doc.id,
          documentDate: moment(mov.paymentDate).format("DD/MM/YYYY"),
          description: mov.description ?? null,
          bankAccount: `${mov.bankAccount.bank.name} ${mov.bankAccount.currency.name}`,
          typeTransaction: mov.transactionType.name,
          amountOrigin: mov.amount,
          movementId: mov.id,
          backAccountOriginId: mov.bankAccount.id,
          transactionTypeId: mov.transactionType.id,
          budgetItemId: mov.budgetItem.id,
          codeMovement: mov.code,
          documentTypeName: doc.documentType.name,
          partyName: doc.party.name,
          partyId: doc.party.id,
        };
      });
  }

  async updateReversal(id: string, updateData: any) {

    // 1. Actualizar documento principal
    await this.prisma.zentraDocument.update({
      where: { id },
      data: {
        code: updateData.code,
        description: updateData.description,
        budgetItemId: updateData.budgetItemId,
        documentTypeId: updateData.documentTypeId,
        partyId: updateData.partyId,
      },
    });

    // 2. Buscar el movimiento asociado
    const movement = await this.prisma.zentraMovement.findFirst({
      where: { documentId: id, deletedAt: null },
    });

    // 3. Si existe movimiento, actualizarlo
    if (movement) {
      await this.zentraMovementService.update(movement.id, {
        amount: updateData.amountOrigin,
        autorizeDate: updateData.documentDate,
        generateDate: updateData.documentDate,
        paymentDate: updateData.documentDate,
        code: updateData.codeMovement,
        description: updateData.description,
        idFirebase: !movement.idFirebase ? '' : movement.idFirebase,
        documentId: !movement.documentId ? '' : movement.documentId,
        transactionTypeId: updateData.transactionTypeId,
        bankAccountId: updateData.backAccountOriginId,
        budgetItemId: updateData.budgetItemId,
        movementCategoryId: movement.movementCategoryId,
        movementStatusId: movement.movementStatusId,
      });
    }

    // 4. Retornar algo (si quieres)
    return {
      id,
      updated: true,
    };
  }

  // Cuadre

  async createCuadre(dataDocument: any) {

    const document = await this.createDocument(dataDocument);

    await this.createMovement({
      code: dataDocument.codeMovement,
      description: dataDocument.description,
      documentId: document.id,
      amount: dataDocument.amountOrigin,
      transactionTypeId: dataDocument.transactionTypeId,
      movementCategoryId: dataDocument.movementCategoryId,
      budgetItemId: dataDocument.budgetItemId,
      bankAccountId: dataDocument.backAccountOriginId,
      movementStatusId: dataDocument.movementStatusId,
      date: dataDocument.documentDate,
      idFirebase: dataDocument.idFirebase,
      fromTelecredito: dataDocument.fromTelecredito ?? false,
    });

    return { message: 'Cuadre creado correctamente' };
  }

  async removeCuadre(id: string) {
    return this.removeDocumentWithMovements(id);
  }

  async findByFiltersCuadre(filters: {
    projectId?: string;
    documentCategoryId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const where = this.buildDocumentFilters(filters);

    const results = await this.prisma.zentraDocument.findMany({
      where,
      orderBy: { documentDate: 'desc' },
      select: {
        id: true,
        party: true,
        documentType: true,
        movements: {
          where: { deletedAt: null },
          select: {
            id: true,
            amount: true,
            code: true,
            paymentDate: true,
            description: true,
            budgetItem: {
              select: {
                id: true,
              }
            },
            transactionType: {
              select: {
                id: true,
                name: true
              }
            },
            bankAccount: {
              select: {
                id: true,
                bank: { select: { name: true } },
                currency: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    return results
      .filter((doc) => doc.movements.length > 0)
      .map((doc) => {
        const mov = doc.movements[0];
        return {
          id: doc.id,
          documentDate: moment(mov.paymentDate).format("DD/MM/YYYY"),
          description: mov.description ?? null,
          bankAccount: `${mov.bankAccount.bank.name} ${mov.bankAccount.currency.name}`,
          typeTransaction: mov.transactionType.name,
          amountOrigin: mov.amount,
          movementId: mov.id,
          backAccountOriginId: mov.bankAccount.id,
          transactionTypeId: mov.transactionType.id,
          budgetItemId: mov.budgetItem.id,
          codeMovement: mov.code,
          documentTypeName: doc.documentType.name,
          partyName: doc.party.name,
          partyId: doc.party.id,
        };
      });
  }

  async updateCuadre(id: string, updateData: any) {

    // 1. Actualizar documento principal
    await this.prisma.zentraDocument.update({
      where: { id },
      data: {
        code: updateData.code,
        description: updateData.description,
        budgetItemId: updateData.budgetItemId,
        documentTypeId: updateData.documentTypeId,
        partyId: updateData.partyId,
      },
    });

    // 2. Buscar el movimiento asociado
    const movement = await this.prisma.zentraMovement.findFirst({
      where: { documentId: id, deletedAt: null },
    });

    // 3. Si existe movimiento, actualizarlo
    if (movement) {
      await this.zentraMovementService.update(movement.id, {
        amount: updateData.amountOrigin,
        autorizeDate: updateData.documentDate,
        generateDate: updateData.documentDate,
        paymentDate: updateData.documentDate,
        code: updateData.codeMovement,
        description: updateData.description,
        idFirebase: !movement.idFirebase ? '' : movement.idFirebase,
        documentId: !movement.documentId ? '' : movement.documentId,
        transactionTypeId: updateData.transactionTypeId,
        bankAccountId: updateData.backAccountOriginId,
        budgetItemId: updateData.budgetItemId,
        movementCategoryId: movement.movementCategoryId,
        movementStatusId: movement.movementStatusId,
      });
    }

    // 4. Retornar algo (si quieres)
    return {
      id,
      updated: true,
    };
  }





  // Scheduled Income Document

  async createScheduledIncome(dataDocument: any) {
    const document = await this.createDocument(dataDocument);
    await this.zentraScheduledIncomeDocumentService.create({
      documentId: document.id,
      brokerId: dataDocument.brokerId,
      saleTypeId: dataDocument.saleTypeId,
      lotId: dataDocument.lotId,
      statusId: dataDocument.statusId,
      transactionNatureId: dataDocument.transactionNatureId,

      // Extra info
      serialNumber: dataDocument.serialNumber,
      referenceCode: dataDocument.referenceCode,
      placeOfIssue: dataDocument.placeOfIssue,

      acceptorName1: dataDocument.acceptorName1,
      acceptorDni1: dataDocument.acceptorDni1,
      acceptorPhone1: dataDocument.acceptorPhone1,

      acceptorName2: dataDocument.acceptorName2,
      acceptorDni2: dataDocument.acceptorDni2,
      acceptorPhone2: dataDocument.acceptorPhone2,

      permanentGuarantorName: dataDocument.permanentGuarantorName,
      permanentGuarantorAddress: dataDocument.permanentGuarantorAddress,
      permanentGuarantorDni: dataDocument.permanentGuarantorDni,
      permanentGuarantorPhone: dataDocument.permanentGuarantorPhone,

      parkingSpot1: dataDocument.parkingSpot1,
      parkingSpot2: dataDocument.parkingSpot2,


    });

    return { message: 'Scheduled Income creado correctamente' };
  }

  async findByFiltersScheduledIncome(filters: {
    documentCategoryId?: string;
    documentStatusId?: string;
    partyId?: string;
    startDate?: string;
    endDate?: string;
    projectId?: string;
    companyId?: string;
  }) {
    const where = this.buildDocumentFilters(filters);

    const results = await this.prisma.zentraDocument.findMany({
      where,
      include: {
        transactionType: true,
        documentStatus: true,
        documentType: true,
        party: {
          include: {
            partyDocuments: {
              where: {
                deletedAt: null,
                documentHierarchyId: PARTY_DOCUMENT_HIERARCHY.PRINCIPAL,
              },
              take: 1,
              include: {
                documentType: true,
                documentHierarchy: true,
              },
            },
            partyRole: true,
          },
        },
        currency: true,
        budgetItem: {
          include: {
            definition: {
              include: {
                project: true,
              }
            },
            currency: true,
          },
        },
        user: true,
        documentCategory: true,
        scheduledIncomeDocuments: {
          where: { deletedAt: null },
          include: {
            broker: true,
            saleType: true,
            lot: true,
            status: true,
            transactionNature: true,
            installments: {
              where: { deletedAt: null },
              include: {
                currency: true,
                installmentStatus: true,
              },
            },
          },
        },
      },
      orderBy: {
        documentDate: 'desc',
      },
    });

    return results.map((doc) => {
      const sched = doc.scheduledIncomeDocuments?.[0];

      // ✅ Cálculo de cuotas e importe total
      const installments = sched?.installments ?? [];
      const totalInstallments = installments.length;
      const totalAmountInstallments = installments.reduce(
        (sum, inst) => sum + Number(inst.totalAmount ?? 0),
        0
      );
      const totalPaidAmountInstallments = installments.reduce(
        (sum, inst) => sum + Number(inst.paidAmount ?? 0),
        0
      );

      const principalDoc = doc.party?.partyDocuments?.[0];

      return {

        id: doc.id,
        code: doc.code,
        description: doc.description,

        totalAmount: doc.totalAmount,
        taxAmount: doc.taxAmount,
        netAmount: doc.netAmount,
        detractionRate: doc.detractionRate,
        detractionAmount: doc.detractionAmount,
        amountToPay: doc.amountToPay,
        paidAmount: doc.paidAmount,

        registeredAt: moment(doc.registeredAt).format('DD/MM/YYYY'),
        documentDate: moment(doc.documentDate).format('DD/MM/YYYY'),
        expireDate: moment(doc.expireDate).format('DD/MM/YYYY'),

        transactionTypeId: doc.transactionType?.id,
        transactionTypeName: doc.transactionType?.name,

        documentTypeId: doc.documentType?.id,
        documentTypeName: doc.documentType?.name,

        partyId: doc.party?.id,
        partyName: doc.party?.name,
        partyAddress: doc.party?.address,
        partyDocument: principalDoc?.document ?? '',

        documentStatusId: doc.documentStatus?.id,
        documentStatusName: doc.documentStatus?.name,

        budgetItemId: doc.budgetItem?.id,
        budgetItemName: doc.budgetItem
          ? `${doc.budgetItem.definition.project.name} - ${doc.budgetItem.definition.name} - ${doc.budgetItem.currency.name}`
          : null,

        currencyId: doc.currency?.id,
        currencyName: doc.currency?.name,

        userId: doc.user?.id,

        documentCategoryId: doc.documentCategory?.id,
        documentCategoryName: doc.documentCategory?.name,

        observation: doc.observation,
        idFirebase: doc.idFirebase,

        scheduledIncomeDocumentId: sched?.id,

        brokerId: sched?.broker?.id ?? null,
        brokerName: sched?.broker?.name ?? null,

        transactionNatureId: sched?.transactionNature?.id ?? null,
        transactionNatureName: sched?.transactionNature?.name ?? null,

        saleTypeId: sched?.saleType?.id ?? null,
        saleTypeName: sched?.saleType?.name ?? null,

        lotId: sched?.lot?.id ?? null,
        lotName: sched?.lot?.name ?? null,
        lotCode: sched?.lot?.code ?? null,
        lotNumber: sched?.lot?.number ?? null,
        lotBlock: sched?.lot?.block ?? null,

        lotComplete: `${sched?.saleType?.name ?? null} ${sched?.lot?.name ?? null}`,
        lotVercel: `${sched?.lot?.block ?? null}-${sched?.lot?.number ?? null}`,

        statusId: sched?.status?.id ?? null,
        statusName: sched?.status?.name ?? null,

        totalInstallments: totalInstallments,
        totalAmountInstallments: totalAmountInstallments,
        totalPaidAmountInstallments: totalPaidAmountInstallments,

        serialNumber: sched?.serialNumber ?? '',
        referenceCode: sched?.referenceCode ?? '',
        placeOfIssue: sched?.placeOfIssue ?? '',

        acceptorName1: sched?.acceptorName1 ?? '',
        acceptorDni1: sched?.acceptorDni1 ?? '',
        acceptorPhone1: sched?.acceptorPhone1 ?? '',

        acceptorName2: sched?.acceptorName2 ?? '',
        acceptorDni2: sched?.acceptorDni2 ?? '',
        acceptorPhone2: sched?.acceptorPhone2 ?? '',

        permanentGuarantorName: sched?.permanentGuarantorName ?? '',
        permanentGuarantorAddress: sched?.permanentGuarantorAddress ?? '',
        permanentGuarantorDni: sched?.permanentGuarantorDni ?? '',
        permanentGuarantorPhone: sched?.permanentGuarantorPhone ?? '',

        parkingSpot1: sched?.parkingSpot1 ?? '',
        parkingSpot2: sched?.parkingSpot2 ?? ''

      };
    });

  }

  async findByFiltersScheduledIncomeWithDetail(filters: {
    companyId?: string;
  }) {
    const installments = await this.prisma.zentraInstallment.findMany({
      where: {
        deletedAt: null,
        scheduledIncomeDocument: {
          document: {
            budgetItem: {
              definition: {
                project: { companyId: filters.companyId }
              }
            }
          }
        }
      },
      include: {
        installmentStatus: true,
        currency: true,
        scheduledIncomeDocument: {
          include: {
            lot: true,
            saleType: true,
            transactionNature: true,
            document: {
              include: {
                currency: true,
                party: true,
                budgetItem: {
                  include: {
                    definition: {
                      include: {
                        project: true
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });

    const mappedResults = installments.map((inst) => {
      const doc = inst.scheduledIncomeDocument?.document;
      const sched = inst.scheduledIncomeDocument;

      return {
        // 🔹 Cabecera (Desde Document y Scheduled)
        documentId: doc?.id ?? null,
        projectName: doc?.budgetItem?.definition?.project?.name ?? null,
        documentTotalAmount: doc?.totalAmount ?? 0,
        documentAmountToPay: doc?.amountToPay ?? 0,
        documentCurrencyId: doc?.currency?.id ?? null,
        documentCurrencyName: doc?.currency?.name ?? null,
        partyName: doc?.party?.name ?? null,

        lotId: sched?.lot?.id ?? null,
        lotName: sched?.lot?.name ?? null,
        lotCode: sched?.lot?.code ?? null,
        lotSaleType: sched?.saleType?.name ?? null,
        lotTransactionNature: sched?.transactionNature?.name ?? null,

        // 🔹 Cuota (Desde Installment)
        installmentId: inst.id,
        letra: inst.letra,
        installmentStatusId: inst.installmentStatus?.id,
        installmentStatusName: inst.installmentStatus?.name,
        dueDate: moment(inst.dueDate).format('DD/MM/YYYY'),
        description: inst.description,
        capital: inst.capital,
        interest: inst.interest,
        extra: inst.extra,
        totalAmount: inst.totalAmount,
        paidAmount: inst.paidAmount,

        // Campos adicionales del segundo esquema si los necesitas:
        currencyId: inst.currency?.id,
        currencyName: inst.currency?.name,
        code: inst.code ?? '',

      };
    });

    // Aplicamos el mismo ordenamiento lógico
    return mappedResults.sort((a, b) => {
      // 1️⃣ Proyecto
      const projectCompare = (a.projectName || '').localeCompare(
        b.projectName || '',
        'es',
        { sensitivity: 'base' }
      );
      if (projectCompare !== 0) return projectCompare;

      // 2️⃣ Lote
      if (!a.lotCode) return 1;
      if (!b.lotCode) return -1;
      const lotCompare = a.lotCode.localeCompare(b.lotCode, 'es', { numeric: true });
      if (lotCompare !== 0) return lotCompare;

      // 3️⃣ Letra
      return (a.letra ?? 0) - (b.letra ?? 0);
    });
  }

  async updateScheduledIncome(id: string, updateData: any) {
    return this.prisma.$transaction(
      async (tx) => {
        // 1. Actualizar el documento principal (sin include)
        await tx.zentraDocument.update({
          where: { id },
          data: {
            code: updateData.code,
            description: updateData.description,
            totalAmount: updateData.totalAmount,
            taxAmount: updateData.taxAmount,
            netAmount: updateData.netAmount,
            detractionRate: updateData.detractionRate,
            detractionAmount: updateData.detractionAmount,
            amountToPay: updateData.amountToPay,
            paidAmount: updateData.paidAmount,
            registeredAt: new Date(updateData.registeredAt),
            documentDate: new Date(updateData.documentDate),
            expireDate: new Date(updateData.expireDate),
            transactionTypeId: updateData.transactionTypeId,
            documentTypeId: updateData.documentTypeId,
            partyId: updateData.partyId,
            documentStatusId: updateData.documentStatusId,
            budgetItemId: updateData.budgetItemId,
            currencyId: updateData.currencyId,
            userId: updateData.userId,
            documentCategoryId: updateData.documentCategoryId,
            observation: updateData.observation,
            idFirebase: updateData.idFirebase,
          },
        });

        // 2. Actualizar ScheduledIncomeDocument (si existe)
        const scheduled = await tx.zentraScheduledIncomeDocument.findFirst({
          where: { documentId: id, deletedAt: null },
          select: { id: true }, // solo traer el id
        });

        if (scheduled) {
          await tx.zentraScheduledIncomeDocument.update({
            where: { id: scheduled.id },
            data: {
              brokerId: updateData.brokerId,
              saleTypeId: updateData.saleTypeId,
              lotId: updateData.lotId,
              statusId: updateData.statusId,
              transactionNatureId: updateData.transactionNatureId,

              serialNumber: updateData.serialNumber,
              referenceCode: updateData.referenceCode,
              placeOfIssue: updateData.placeOfIssue,

              acceptorName1: updateData.acceptorName1,
              acceptorDni1: updateData.acceptorDni1,
              acceptorPhone1: updateData.acceptorPhone1,

              acceptorName2: updateData.acceptorName2,
              acceptorDni2: updateData.acceptorDni2,
              acceptorPhone2: updateData.acceptorPhone2,

              permanentGuarantorName: updateData.permanentGuarantorName,
              permanentGuarantorAddress: updateData.permanentGuarantorAddress,
              permanentGuarantorDni: updateData.permanentGuarantorDni,
              permanentGuarantorPhone: updateData.permanentGuarantorPhone,

              parkingSpot1: updateData.parkingSpot1,
              parkingSpot2: updateData.parkingSpot2,

            },
          });
        }



        // 3. Retornar algo simple (ej: solo el id actualizado)
        return {
          id,
          updated: true,
        };
      },
      {
        timeout: 20000,
        maxWait: 15000,
      },
    );
  }

  async removeScheduledIncome(id: string) {
    return this.removeDocumentWithScheduledIncome(id);
  }

  async removeScheduledDocument(id: string) {
    return this.prisma.zentraDocument.update({
      where: { id },
      data: { deletedAt: new Date() }
    });
  }

  async findByFiltersScheduledIncomeReport(filters: { projectId: string, documentCategoryId: string, transactionNatureId: string }) {

    const documentList = await this.prisma.zentraDocument.findMany({
      where: {
        deletedAt: null,
        budgetItem: {
          definition: {
            projectId: filters.projectId,
          },
        },
        documentCategoryId: filters.documentCategoryId
      },
      include: {
        party: true,
        currency: true,
        budgetItem: {
          include: {
            definition: true,
            currency: true,
          },
        },
        scheduledIncomeDocuments: {
          where: { deletedAt: null, transactionNatureId: filters.transactionNatureId },
          include: {
            broker: true,
            saleType: true,
            lot: {
              include: { status: true }, // importante para lot.status.title
            },
            status: true,
            installments: true
          },
        },
      },
      orderBy: {
        documentDate: 'desc',
      },
    });

    const lots = await this.prisma.landingLot.findMany({
      where: {
        deletedAt: null,
        page: {
          zentraProjects: {
            some: {
              zentraProjectId: filters.projectId,
            },
          },
        },
      },
      include: { status: true },
      orderBy: {
        name: 'asc',
      },
    });


    const reportData = documentList.map((doc) => {
      const lastScheduled = doc.scheduledIncomeDocuments[0];

      const lot = lastScheduled?.lot;
      const lastBroker = lastScheduled?.broker;
      const lastSaleType = lastScheduled?.saleType;

      const installments = lastScheduled?.installments ?? [];



      const amountToPay = installments.reduce((sum, inst) => {
        return sum + Number(inst.totalAmount || 0);
      }, 0);

      const paidAmount = installments.reduce((sum, inst) => {

        if (inst.installmentStatusId === INSTALLMENT_STATUS.PAGADO) {
          return sum + Number(inst.totalAmount || 0);
        }

        if (inst.installmentStatusId === INSTALLMENT_STATUS.PARCIAL) {
          return sum + Number(inst.paidAmount || 0);
        }

        return sum;
      }, 0);

      const paidAmountInstallment = installments.reduce((sumTemp, inst) => {

        if (inst.installmentStatusId === INSTALLMENT_STATUS.PAGADO) {
          return sumTemp + Number(inst.paidAmount || 0);
        }

        if (inst.installmentStatusId === INSTALLMENT_STATUS.PARCIAL) {
          return sumTemp + Number(inst.paidAmount || 0);
        }


        return sumTemp;
      }, 0);


      return {
        id: doc.id,

        lotId: lot?.id || '',
        name: lot?.name || '',
        area: Number(lot?.area || 0),
        block: lot?.block || '',
        number: lot?.number || 0,
        status: lot?.status?.title || '',
        statusId: lot?.status?.id || '',

        documentDate: doc.documentDate
          ? moment(doc.documentDate).format('DD/MM/YYYY')
          : '',
        documentCurrencyName: doc.currency?.name || '',
        documentCurrencyId: doc.currency?.id || '',
        documentAmountToPay: amountToPay,
        documentPaidAmount: paidAmount,

        paidAmountInstallment: paidAmountInstallment,


        documentPendingAmount: Math.round((amountToPay - paidAmount) * 100) / 100,

        brokerName: lastBroker?.name || '',
        saleTypeName: lastSaleType?.name || '',
        saleTypeId: lastSaleType?.id || '',

        partyName: doc.party?.name || '',
        commission1: amountToPay * 0.02,
        commission2: amountToPay * 0.015,
        progressPercent: (() => {
          if (amountToPay <= 0) return '0%';
          const percent = (paidAmount / amountToPay) * 100;
          const rounded = Math.min(Math.round(percent), 100);
          return `${rounded}%`;
        })(),
      };
    });

    const lotIdsWithDocs = new Set(reportData.map((r) => r.lotId));



    const missingLots = lots
      .filter((lot) => !lotIdsWithDocs.has(lot.id))
      .map((lot) => ({
        id: lot.id,
        lotId: lot.id,
        name: lot.name,
        area: Number(lot.area || 0),
        block: lot?.block || '',
        number: lot?.number || 0,
        status: '',
        statusId: lot?.status?.id || '',
        saleTypeId: '',
        saleTypeName: '',
        documentDate: '',
        documentCurrencyName: '',
        documentCurrencyId: '',
        documentAmountToPay: 0,
        documentPaidAmount: 0,
        paidAmountInstallment: 0,
        documentPendingAmount: 0,
        brokerName: '',
        partyName: '',
        commission1: 0,
        commission2: 0,
        progressPercent: '0%',
      }));

    // --- 3️⃣ Unir ambos resultados ---
    const finalReport = [...reportData, ...missingLots];

    finalReport.sort((a, b) => {
      // Si no hay nombre de bloque, los dejamos al final
      const blockA = a.block?.toString() || '';
      const blockB = b.block?.toString() || '';

      // Si ambos tienen el mismo bloque, ordenar por número
      if (blockA === blockB) {
        const numA = Number(a.number || 0);
        const numB = Number(b.number || 0);
        return numA - numB;
      }

      // Si los bloques son distintos, ordenar alfabéticamente
      return blockA.localeCompare(blockB);
    });

    return finalReport;
  }

  async findByFiltersScheduledIncomeReportIa(filters: { projectId: string, documentCategoryId: string }) {

    const documentList = await this.prisma.zentraDocument.findMany({
      where: {
        deletedAt: null,
        budgetItem: {
          definition: {
            projectId: filters.projectId,
          },
        },
        documentCategoryId: filters.documentCategoryId
      },
      include: {
        currency: true,
        budgetItem: {
          include: {
            definition: true,
            currency: true,
          },
        },
        scheduledIncomeDocuments: {
          where: { deletedAt: null },
          include: {
            saleType: true,
            lot: {
              include: { status: true },
            },
            installments: {
              where: { deletedAt: null }
            },
            status: true,
          },
        },
      },
      orderBy: {
        documentDate: 'desc',
      },
    });

    const lots = await this.prisma.landingLot.findMany({
      where: {
        deletedAt: null,
        page: {
          zentraProjects: {
            some: {
              zentraProjectId: filters.projectId,
            },
          },
        },
      },
      include: { status: true },
      orderBy: {
        name: 'asc',
      },
    });


    const reportData = documentList.map((doc) => {
      const lastScheduled = doc.scheduledIncomeDocuments[0];
      const lot = lastScheduled?.lot;
      const lastSaleType = lastScheduled?.saleType;

      const amountToPay = Number(doc.amountToPay || 0);
      const paidAmount = Number(doc.paidAmount || 0);

      return {
        id: doc.id,
        lotId: lot?.id || '',
        name: lot?.name || '',
        area: Number(lot?.area || 0),
        status: lot?.status?.title || '',

        documentDate: doc.documentDate
          ? moment(doc.documentDate).format('DD/MM/YYYY')
          : '',

        documentCurrencyName: doc.currency?.name || '',
        documentCurrencyId: doc.currency?.id || '',

        documentAmountToPay: amountToPay,
        documentPaidAmount: paidAmount,
        documentPendingAmount: amountToPay - paidAmount,

        saleTypeName: lastSaleType?.name || '',

        progressPercent: (() => {
          if (amountToPay <= 0) return '0%';
          const percent = (paidAmount / amountToPay) * 100;
          const rounded = Math.min(Math.round(percent), 100);
          return `${rounded}%`;
        })(),

        installments: lastScheduled.installments || [],
        installmentsTotal: lastScheduled?.installments?.length || 0
      };
    });


    const movementDate = moment()
      .startOf('day')
      .toDate();

    const exchangeRate = await this.zentraExchangeRateService.getOrFetchRate(movementDate);

    const rate = Number(exchangeRate.buyRate);

    // Transformamos el arreglo existente sin mutar el original
    const reportDataUsd = reportData.map((item) => {
      const isSoles = item.documentCurrencyId === CURRENCY.SOLES;

      const factor = isSoles ? 1 / rate : 1; // si está en soles, dividimos

      const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

      const amountToPayUsd = round2(Number(item.documentAmountToPay) * factor);
      const paidAmountUsd = round2(Number(item.documentPaidAmount) * factor);
      const pendingAmountUsd = round2(Number(item.documentPendingAmount) * factor);

      const installments = item.installments?.map((inst) => {
        const isSolesInstallment = inst.currencyId === CURRENCY.SOLES;
        const instFactor = isSolesInstallment ? 1 / rate : 1;

        return {
          ...inst,
          amountUsd: round2(Number(inst.totalAmount) * instFactor),
          currencyId: CURRENCY.DOLARES,
          currencyName: 'Dólares',
        };
      }) || [];

      // Paso 4: Calcular promedio de cuotas dolarizadas
      const totalInstallments = installments.length;
      const totalInstallmentsUsd = round2(installments.reduce(
        (sum, inst) => sum + (inst.amountUsd || 0),
        0
      ));
      const avgInstallmentUsd =
        totalInstallments > 0 ? round2(totalInstallmentsUsd / totalInstallments) : 0;


      return {
        ...item,
        documentAmountToPay: amountToPayUsd,
        documentPaidAmount: paidAmountUsd,
        documentPendingAmount: pendingAmountUsd,
        documentCurrencyId: CURRENCY.DOLARES,
        documentCurrencyName: 'Dólares',

        avgInstallmentUsd,
        totalInstallmentsUsd,
      };
    });

    const lotIdsWithDocs = new Set(reportDataUsd.map((r) => r.lotId));

    const missingLots = lots
      .filter((lot) => !lotIdsWithDocs.has(lot.id))
      .map((lot) => ({
        id: lot.id,
        lotId: lot.id,
        name: lot.name,
        area: Number(lot.area || 0),
        status: 'Disponible',
        saleTypeName: '',
        documentDate: '',
        documentCurrencyName: '',
        documentCurrencyId: '',
        documentAmountToPay: 0,
        documentPaidAmount: 0,
        documentPendingAmount: 0,
        progressPercent: '0%',
        installmentsTotal: 0,

        avgInstallmentUsd: 0,
        totalInstallmentsUsd: 0,

      }));

    const setReport = [...reportDataUsd, ...missingLots];


    let finalReport: any = [];

    for (let item of setReport) {
      let itemlot = {
        name: item.name,
        area: item.area,
        status: item.status,
        documentDate: item.documentDate,
        documentCurrencyName: item.documentCurrencyName,
        documentAmountToPay: item.documentAmountToPay,
        documentPaidAmount: item.documentPaidAmount,
        documentPendingAmount: item.documentPendingAmount,
        saleTypeName: item.saleTypeName,
        progressPercent: item.progressPercent,
        installmentsTotal: item.installmentsTotal,

        avgInstallmentUsd: item.avgInstallmentUsd,
        totalInstallmentsUsd: item.totalInstallmentsUsd,

      }
      finalReport.push(itemlot)
    }

    return finalReport;
  }


  async getSalesDetailedReport(filters: {
    projectId?: string;
    companyId?: string;
    startDate?: string;
    endDate?: string;
  }) {

    const whereClause: any = {
      deletedAt: null,
      transactionNatureId: TRANSACTION_NATURE.VENTA,
      document: {
        deletedAt: null,
        budgetItem: {
          definition: {
            project: {
              // 📌 EXCLUSIÓN GLOBAL: No importa la compañía, este proyecto nunca se cargará
              id: {
                notIn: Object.values(PROJECT_NO_SALES)
              }
            }
          }
        },
        // Mantenemos el filtro de fechas por si el usuario quiere acotar el reporte por rango de tiempo
        ...((filters.startDate || filters.endDate) && {
          documentDate: {
            ...(filters.startDate && { gte: new Date(filters.startDate) }),
            ...(filters.endDate && { lte: new Date(filters.endDate) }),
          }
        })
      }
    };

    const sales = await this.prisma.zentraScheduledIncomeDocument.findMany({
      where: whereClause,
      include: {
        lot: {
          include: {
            page: {
              include: {
                zentraProjects: {
                  include: { zentraProject: true }
                }
              }
            }
          }
        },
        document: {
          include: {
            currency: true,
            party: {
              include: {
                partyDocuments: {
                  where: {
                    deletedAt: null,
                    documentHierarchyId: PARTY_DOCUMENT_HIERARCHY.PRINCIPAL // Trae solo el principal (DNI/RUC)
                  }
                }
              }
            },
            budgetItem: {
              include: {
                definition: {
                  include: { project: true }
                }
              }
            },
            documentStatus: true
          }
        },
        broker: true, // Asumido como el vendedor
        status: true,
        installments: {
          where: { deletedAt: null },
          orderBy: { letra: 'asc' },
          include: {
            movements: {
              where: { deletedAt: null },
              include: {
                bankAccount: true,
                exchangeRate: true
              }
            }
          }
        }
      }
    });

    const lastExchangeRate = await this.prisma.zentraExchangeRate.findFirst({
      where: {
        deletedAt: null,
      },
      orderBy: {
        date: 'desc', // Trae la fecha más alta/reciente registrada
      },
    });

    // Si no hay ningún TC en la BD, usamos un valor por defecto seguro para no romper cálculos
    const tcAplicado = lastExchangeRate ? Number(lastExchangeRate.sellRate) : 3.75;

    const mappedResults = sales.map((sale, index) => {
      const doc = sale.document;
      const party = doc?.party;
      const lot = sale.lot;
      const project = doc?.budgetItem?.definition?.project;
      const installments = sale.installments ?? [];

      // 1️⃣ Lógica para el número de contrato autoincremental
      const numeroContratoCorrelativo = (index + 1).toString();

      // 2️⃣ Extraer el Documento de Identidad Principal (DNI o RUC) del Party
      const principalDocumentObj = party?.partyDocuments?.[0];
      const clienteDniReal = principalDocumentObj?.document ?? party?.document ?? null;

      // 3️⃣ Datos de contacto directos del modelo ZentraParty
      const clienteTelefonoReal = party?.phone ?? null;
      const clienteEmailReal = party?.email ?? null;

      // Lógica de cuotas (Fechas e importes)
      const firstInstallment = installments[0];
      const fechaPrimeraCuota = firstInstallment
        ? moment(firstInstallment.dueDate).format('DD/MM/YYYY')
        : null;

      const cuotasPendientes = installments.filter(inst =>
        inst.installmentStatusId === INSTALLMENT_STATUS.PENDIENTE
      );

      // 2️⃣ El número de meses de saldo es la cantidad de cuotas que cumplen con esa condición
      const mesesSaldoReal = cuotasPendientes.length;


      const isDolar = doc?.currencyId === CURRENCY.DOLARES;
      const totalAmount = Number(doc?.amountToPay ?? 0);

      const precioTotalUsd = isDolar ? totalAmount : (totalAmount / tcAplicado);
      const precioTotalPen = isDolar ? (totalAmount * tcAplicado) : totalAmount;


      const inicialInstallment = installments.find(i => i.letra === 1);
      let totalPagadoInicialDolares = 0;

      if (inicialInstallment && inicialInstallment.movements) {
        // Recorremos cada movimiento/pago asociado a la inicial
        inicialInstallment.movements.forEach(mov => {

          const esCuentaDolares = mov.bankAccount?.currencyId === CURRENCY.DOLARES;
          const montoMovimiento = Number(mov.amount ?? 0);

          if (esCuentaDolares) {
            totalPagadoInicialDolares += montoMovimiento;
          } else {
            const tcMovimiento = mov.exchangeRate ? Number(mov.exchangeRate.buyRate) : tcAplicado;
            if (tcMovimiento > 0) {
              totalPagadoInicialDolares += (montoMovimiento / tcMovimiento);
            }
          }
        });
      }

      return {
        proyecto_codigo: project?.name ?? null,
        numero_contrato: numeroContratoCorrelativo, // 📌 Correlativo puro (1, 2, 3...)
        fecha_venta: doc?.documentDate ? moment(doc.documentDate).format('DD/MM/YYYY') : null,

        // 📌 Datos del Cliente extraídos con precisión de ZentraParty
        cliente_nombre: party?.name ?? null,
        cliente_dni: clienteDniReal,
        cliente_telefono: clienteTelefonoReal,
        cliente_email: clienteEmailReal,

        // Datos del Lote
        lote_codigo: lot?.name ?? null,
        lote_manzana: lot?.block ?? null,
        lote_numero: lot?.number ?? null,
        area_m2: lot?.area ? Number(lot.area) : null,
        precio_usd_m2: lot?.pricePerSquareMeter ? Number(lot.pricePerSquareMeter) : null,
        precio_usd_lote: lot?.totalPrice ? Number(lot.totalPrice) : null,

        // Datos Financieros y Moneda
        precio_total_usd: Number(precioTotalUsd.toFixed(2)),
        precio_total_pen: Number(precioTotalPen.toFixed(2)),

        tc_aplicado: tcAplicado,

        pct_inicial: Number(totalPagadoInicialDolares.toFixed(2)),

        meses_saldo: mesesSaldoReal,
        fecha_primera_cuota: fechaPrimeraCuota,

        // Vendedor y Estado
        vendedor_nombre: sale.broker?.name ?? null,
        comision_pct: 0,
        estado: sale.document.documentStatus?.name,

        fecha_cancelacion: '',
        motivo_cancelacion: '',
        notas: ''
      };
    });

    // 4. Ordenamiento por Proyecto y por Código de Lote
    return mappedResults.sort((a, b) => {
      const projectCompare = (a.proyecto_codigo || '').localeCompare(b.proyecto_codigo || '', 'es');
      if (projectCompare !== 0) return projectCompare;

      if (!a.lote_codigo) return 1;
      if (!b.lote_codigo) return -1;
      return a.lote_codigo.localeCompare(b.lote_codigo, 'es', { numeric: true });
    });
  }


  async getCollectionDetailedReport(filters: {
    startDate?: string;
    endDate?: string;
  }) {
    // 1️⃣ Obtener el tipo de cambio más reciente registrado (Mismo fallback que el anterior)
    const lastExchangeRate = await this.prisma.zentraExchangeRate.findFirst({
      where: { deletedAt: null },
      orderBy: { date: 'desc' },
    });
    const tcAplicado = lastExchangeRate ? Number(lastExchangeRate.sellRate) : 3.75;

    // 2️⃣ Construcción del Where Clause enfocado en traer los documentos de venta válidos
    const whereClause: any = {
      deletedAt: null,
      transactionNatureId: TRANSACTION_NATURE.VENTA,
      document: {
        deletedAt: null,
        budgetItem: {
          definition: {
            project: {
              id: {
                notIn: Object.values(PROJECT_NO_SALES) // Mantiene la exclusión de los 3 proyectos
              }
            }
          }
        },
        ...((filters.startDate || filters.endDate) && {
          documentDate: {
            ...(filters.startDate && { gte: new Date(filters.startDate) }),
            ...(filters.endDate && { lte: new Date(filters.endDate) }),
          }
        })
      }
    };

    // 3️⃣ Consulta a la Base de Datos
    const sales = await this.prisma.zentraScheduledIncomeDocument.findMany({
      where: whereClause,
      include: {
        document: {
          include: {
            party: {
              include: {
                partyDocuments: {
                  where: {
                    deletedAt: null,
                    documentHierarchyId: PARTY_DOCUMENT_HIERARCHY.PRINCIPAL
                  }
                }
              }
            },
            budgetItem: {
              include: {
                definition: {
                  include: { project: true }
                }
              }
            }
          }
        },
        installments: {
          where: {
            deletedAt: null,
            // 📌 REGLA CRÍTICA: Solo cuotas que tengan amortizaciones parciales o totales
            installmentStatusId: {
              in: [INSTALLMENT_STATUS.PAGADO, INSTALLMENT_STATUS.PARCIAL]
            }
          },
          orderBy: { letra: 'asc' },
          include: {
            movements: {
              where: { deletedAt: null },
              include: {
                bankAccount: {
                  include: { bank: true } // Incluye el banco de la cuenta
                },
                exchangeRate: true
              }
            }
          }
        }
      }
    });

    const collectionResults: any[] = [];

    // 4️⃣ Mapeo de datos: Iteramos por cada venta y desglosamos sus cuotas cobradas
    sales.forEach((sale) => {
      const doc = sale.document;
      const party = doc?.party;
      const project = doc?.budgetItem?.definition?.project;
      const installments = sale.installments ?? [];

      // 📌 REGLA: concatenación del Proyecto y del Nombre del Cliente (Proveedor del dinero)
      const projectName = project?.name ?? 'SIN_PROYECTO';
      const partyName = party?.name ?? 'SIN_CLIENTE';
      const numeroContratoConcatenado = `${projectName}-${partyName}`.trim().toUpperCase();

      const principalDocumentObj = party?.partyDocuments?.[0];
      const clienteDniReal = principalDocumentObj?.document ?? party?.document ?? null;

      // Procesamos de manera independiente cada cuota cobrada
      installments.forEach((installment) => {
        let totalPagadoCuotaSoles = 0;
        let nombreBanco = 'VARIOS BANCOS';
        let numeroOperacion = '';
        let fechaCobranza: Date | null = null;

        const movements = installment.movements ?? [];

        movements.forEach((mov, movIndex) => {
          const esCuentaDolares = mov.bankAccount?.currencyId === CURRENCY.DOLARES;
          const montoMovimiento = Number(mov.amount ?? 0);

          // Capturamos la fecha del primer movimiento ejecutor o la del pago general
          if (movIndex === 0) {
            fechaCobranza = mov.paymentDate
            nombreBanco = mov.bankAccount?.bank?.name ?? 'TRANSFERENCIA';
            numeroOperacion = mov.code ?? '';
          } else {
            // Si hay múltiples movimientos concatenamos operaciones si difieren
            if (mov.code && !numeroOperacion.includes(mov.code)) {
              numeroOperacion += `, ${mov.code}`;
            }
          }

          // Calcular el monto ejecutado transformándolo siempre a SOLES (monto_pen)
          if (!esCuentaDolares) {
            // Si la cuenta destino ya está en soles, sumamos directo
            totalPagadoCuotaSoles += montoMovimiento;
          } else {
            // Si la cuenta es en dólares, convertimos a soles multiplicando por el TC del movimiento o el actual
            const tcMovimiento = mov.exchangeRate ? Number(mov.exchangeRate.sellRate) : tcAplicado;
            totalPagadoCuotaSoles += (montoMovimiento * tcMovimiento);
          }
        });

        // Si por alguna razón la cuota no tiene movimientos registrados pero está pagada, tomamos fallback analítico
        if (movements.length === 0) {
          const isDocDolar = doc?.currencyId === CURRENCY.DOLARES;
          const totalAmountInst = Number(installment.paidAmount ?? installment.totalAmount ?? 0);
          totalPagadoCuotaSoles = isDocDolar ? (totalAmountInst * tcAplicado) : totalAmountInst;
          fechaCobranza = installment.dueDate;
        }

        // Estructuramos la fila del CSV solicitada
        collectionResults.push({
          numero_contrato: numeroContratoConcatenado,
          cliente_dni: clienteDniReal,
          numero_cuota_planificada: installment.letra, // Correlativo de la cuota (0, 1, 2...)
          fecha_cobranza: fechaCobranza ? moment(fechaCobranza).format('DD/MM/YYYY') : null,
          monto_pen: Number(totalPagadoCuotaSoles.toFixed(2)),
          medio_pago: 'TRANSFERENCIA', // Fijo por regla de negocio
          banco: nombreBanco,
          numero_operacion: numeroOperacion || 'S/N',
          notas: '' // Siempre vacías por regla de negocio
        });
      });
    });

    // 5️⃣ Ordenamiento del reporte por contrato y número de cuota
    return collectionResults.sort((a, b) => {
      const contratoCompare = (a.numero_contrato || '').localeCompare(b.numero_contrato || '', 'es');
      if (contratoCompare !== 0) return contratoCompare;
      return a.numero_cuota_planificada - b.numero_cuota_planificada;
    });
  }




  // Scheduled Debt Document

  async createScheduledDebt(dataDocument: any) {
    const document = await this.createDocument(dataDocument);

    await this.zentraScheduledDebtDocumentService.create({
      documentId: document.id,
    });

    return { message: 'Scheduled Debt creado correctamente' };
  }

  async findByFiltersScheduledDebt(filters: {
    documentCategoryId?: string;
    documentStatusId?: string;
    partyId?: string;
    startDate?: string;
    endDate?: string;
    projectId?: string;
    companyId?: string;
  }) {
    const where = this.buildDocumentFilters(filters);

    const results = await this.prisma.zentraDocument.findMany({
      where,
      include: {
        transactionType: true,
        documentStatus: true,
        documentType: true,
        party: true,
        currency: true,
        budgetItem: {
          include: {
            definition: {
              include: {
                project: true,
              }
            },
            currency: true,
          },
        },
        user: true,
        documentCategory: true,
        scheduledDebtDocuments: {
          where: { deletedAt: null },
          include: {
            installments: {
              where: { deletedAt: null },
              include: {
                currency: true,
                installmentStatus: true,
              },
            },
          },
        },
      },
      orderBy: {
        documentDate: 'desc',
      },
    });

    return results.map((doc) => {
      const sched = doc.scheduledDebtDocuments?.[0];

      // ✅ Cálculo de cuotas e importe total
      const installments = sched?.installments ?? [];
      const totalInstallments = installments.length;
      const totalAmountInstallments = installments.reduce(
        (sum, inst) => sum + Number(inst.totalAmount ?? 0),
        0
      );
      const totalPaidAmountInstallments = installments.reduce(
        (sum, inst) => sum + Number(inst.paidAmount ?? 0),
        0
      );

      return {

        id: doc.id,
        code: doc.code,
        description: doc.description,

        totalAmount: doc.totalAmount,
        taxAmount: doc.taxAmount,
        netAmount: doc.netAmount,
        detractionRate: doc.detractionRate,
        detractionAmount: doc.detractionAmount,
        amountToPay: doc.amountToPay,
        paidAmount: doc.paidAmount,

        registeredAt: moment(doc.registeredAt).format('DD/MM/YYYY'),
        documentDate: moment(doc.documentDate).format('DD/MM/YYYY'),
        expireDate: moment(doc.expireDate).format('DD/MM/YYYY'),

        transactionTypeId: doc.transactionType?.id,
        transactionTypeName: doc.transactionType?.name,

        documentTypeId: doc.documentType?.id,
        documentTypeName: doc.documentType?.name,

        partyId: doc.party?.id,
        partyName: doc.party?.name,
        partyAddress: doc.party?.address,

        documentStatusId: doc.documentStatus?.id,
        documentStatusName: doc.documentStatus?.name,

        budgetItemId: doc.budgetItem?.id,
        budgetItemName: doc.budgetItem
          ? `${doc.budgetItem.definition.project.name} - ${doc.budgetItem.definition.name} - ${doc.budgetItem.currency.name}`
          : null,

        currencyId: doc.currency?.id,
        currencyName: doc.currency?.name,

        userId: doc.user?.id,

        documentCategoryId: doc.documentCategory?.id,
        documentCategoryName: doc.documentCategory?.name,

        observation: doc.observation,
        idFirebase: doc.idFirebase,

        scheduledDebtDocumentId: sched?.id,

        totalInstallments: totalInstallments,
        totalAmountInstallments: totalAmountInstallments,
        totalPaidAmountInstallments: totalPaidAmountInstallments,

      };
    });

  }

  async updateScheduledDebt(id: string, updateData: any) {
    return this.prisma.$transaction(
      async (tx) => {
        // 1. Actualizar el documento principal (sin include)
        await tx.zentraDocument.update({
          where: { id },
          data: {
            code: updateData.code,
            description: updateData.description,
            totalAmount: updateData.totalAmount,
            taxAmount: updateData.taxAmount,
            netAmount: updateData.netAmount,
            detractionRate: updateData.detractionRate,
            detractionAmount: updateData.detractionAmount,
            amountToPay: updateData.amountToPay,
            paidAmount: updateData.paidAmount,
            registeredAt: new Date(updateData.registeredAt),
            documentDate: new Date(updateData.documentDate),
            expireDate: new Date(updateData.expireDate),
            transactionTypeId: updateData.transactionTypeId,
            documentTypeId: updateData.documentTypeId,
            partyId: updateData.partyId,
            documentStatusId: updateData.documentStatusId,
            budgetItemId: updateData.budgetItemId,
            currencyId: updateData.currencyId,
            userId: updateData.userId,
            documentCategoryId: updateData.documentCategoryId,
            observation: updateData.observation,
            idFirebase: updateData.idFirebase,
          },
        });

        // 2. Actualizar ScheduledIncomeDocument (si existe)
        const scheduled = await tx.zentraScheduledDebtDocument.findFirst({
          where: { documentId: id, deletedAt: null },
          select: { id: true }, // solo traer el id
        });

        if (scheduled) {
          await tx.zentraScheduledDebtDocument.update({
            where: { id: scheduled.id },
            data: {
            },
          });
        }

        // 3. Retornar algo simple (ej: solo el id actualizado)
        return {
          id,
          updated: true,
        };
      },
      {
        timeout: 20000,
        maxWait: 15000,
      },
    );
  }

  async removeScheduledDebt(id: string) {
    return this.removeDocumentWithScheduledDebt(id);
  }


  async findByFiltersReportExpenseDetraction(filters: {
    transactionTypeId?: string,
    companyId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { transactionTypeId, companyId, startDate, endDate } = filters;

    const where: any = {
      deletedAt: null,
      // Filtramos para que solo traiga documentos que tengan AL MENOS un movimiento de detracción
      movements: {
        some: {
          paymentCategoryId: PAYMENT_CATEGORY.DETRACCION,
          deletedAt: null,
          // Aplicamos el filtro de fecha de pago directamente en el movimiento
          ...((startDate || endDate) && {
            paymentDate: {
              ...(startDate && { gte: moment(startDate).startOf('day').toDate() }),
              ...(endDate && { lte: moment(endDate).endOf('day').toDate() }),
            }
          })
        }
      }
    };

    // Filtros adicionales del documento
    where.documentCategory = {
      id: {
        in: [
          DOCUMENT_CATEGORY.CLASICO,
          DOCUMENT_CATEGORY.RENDICION_CUENTA,
          DOCUMENT_CATEGORY.CAJA_CHICA
        ]
      }
    };

    if (transactionTypeId && transactionTypeId.trim() !== '') {
      where.transactionType = { id: transactionTypeId };
    }

    if (companyId && companyId.trim() !== '') {
      where.budgetItem = {
        definition: {
          project: { companyId }
        },
      };
    }

    const results = await this.prisma.zentraDocument.findMany({
      where,
      include: {
        documentStatus: true,
        transactionType: true,
        documentType: true,
        party: true,
        accountability: true,
        pettyCash: true,
        movements: {
          // Incluimos los movimientos de detracción para poder obtener la fecha de pago real en el map
          where: {
            paymentCategoryId: PAYMENT_CATEGORY.DETRACCION,
            deletedAt: null
          }
        },
        budgetItem: {
          include: {
            definition: {
              include: {
                project: true,
                category: { include: { budgetCategory: true } },
                nature: true
              }
            },
          }
        },
        currency: true,
        user: true,
        documentCategory: true,
      },
      orderBy: { documentDate: 'desc' }
    });

    if (results.length === 0) return [];

    // --- Lógica de Tipo de Cambio ---
    const exchangeRates = await this.prisma.zentraExchangeRate.findMany({
      orderBy: { date: 'asc' }
    });
    const oldestRate = exchangeRates[0];
    const rateMap = new Map();
    exchangeRates.forEach(r => {
      rateMap.set(moment(r.date).startOf('day').format('YYYY-MM-DD'), r.sellRate);
    });

    return results.map((item) => {
      const dateKey = moment(item.documentDate).format('YYYY-MM-DD');
      const sellRate = rateMap.get(dateKey) || (oldestRate ? oldestRate.sellRate : 1);
      const factor = item.currency.id === CURRENCY.DOLARES ? sellRate : 1;
      const round = (value: number) => Math.round(value * 100) / 100;

      // Lógica de origen
      let originCode = 'Clásico';
      if (item.accountability) {
        originCode = item.accountability.code;
      } else if (item.pettyCash) {
        originCode = item.pettyCash.code;
      }

      // Obtenemos la fecha de pago del primer movimiento de detracción encontrado
      const detractionPaymentDate = item.movements.length > 0
        ? moment(item.movements[0].paymentDate).format('DD/MM/YYYY')
        : 'Pendiente';

      return {
        id: item.id,
        totalAmountPEN: round(Number(item.totalAmount) * factor),
        taxAmountPEN: round(Number(item.taxAmount) * factor),
        netAmountPEN: round(Number(item.netAmount) * factor),
        detractionAmountPEN: round(Number(item.detractionAmount) * factor),
        amountToPayPEN: round(Number(item.amountToPay) * factor),
        paidAmountPEN: round(Number(item.paidAmount) * factor),
        exchangeRateUsed: factor,

        code: item.code,
        description: item.description,
        totalAmount: item.totalAmount,
        taxAmount: item.taxAmount,
        netAmount: item.netAmount,
        detractionRate: item.detractionRate,
        detractionAmount: item.detractionAmount,
        amountToPay: item.amountToPay,
        paidAmount: item.paidAmount,

        registeredAt: moment(item.registeredAt).format('DD/MM/YYYY'),
        documentDate: moment(item.documentDate).format('DD/MM/YYYY'),
        expireDate: moment(item.expireDate).format('DD/MM/YYYY'),
        // Agregamos el campo de fecha de pago de detracción al resultado
        detractionPaymentDate: detractionPaymentDate,

        transactionTypeName: item.transactionType.name,
        documentTypeName: item.documentType.name,
        partyName: item.party.name,
        documentStatusName: item.documentStatus.name,
        projectName: item.budgetItem?.definition?.project?.name || null,
        currencyName: item.currency.name,
        userName: item.user.firstName,
        originCode: originCode,

        // Categorías de presupuesto
        budgetItemNatureName: item.budgetItem?.definition?.nature?.name || '',
        budgetItemCategoryName: item.budgetItem?.definition?.category?.budgetCategory.name || '',
        budgetItemSubCategoryName: item.budgetItem?.definition?.category?.name || '',
      };
    });
  }


  async findByFiltersReportExpense(filters: {
    transactionTypeId?: string,
    documentStatusId?: string;
    companyId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { transactionTypeId, documentStatusId, companyId, startDate, endDate } = filters;

    const where: any = { deletedAt: null };

    where.documentCategory = {
      id: {
        in: [
          DOCUMENT_CATEGORY.CLASICO,
          DOCUMENT_CATEGORY.RENDICION_CUENTA,
          DOCUMENT_CATEGORY.CAJA_CHICA
        ]
      }
    };

    if (startDate || endDate) {
      where.documentDate = {};
      if (startDate) where.documentDate.gte = moment(startDate).startOf('day').toDate();
      if (endDate) where.documentDate.lte = moment(endDate).endOf('day').toDate();
    }

    if (documentStatusId?.trim()) where.documentStatus = { id: documentStatusId };
    if (transactionTypeId?.trim()) where.transactionType = { id: transactionTypeId };
    if (companyId?.trim()) {
      where.budgetItem = { definition: { project: { companyId } } };
    }

    const results = await this.prisma.zentraDocument.findMany({
      where,
      include: {
        documentStatus: true,
        transactionType: true,
        documentType: true,
        party: true,
        accountability: true,
        pettyCash: true,
        budgetItem: {
          include: {
            definition: {
              include: {
                project: true,
                category: { include: { budgetCategory: true } },
                nature: true
              }
            },
          }
        },
        currency: true,
        user: true,
        documentCategory: true,
      },
      orderBy: { documentDate: 'desc' }
    });

    if (results.length === 0) return [];

    const documentDates = results.map(r => r.documentDate.getTime());
    const minDocDate = new Date(Math.min(...documentDates));
    const maxDocDate = new Date(Math.max(...documentDates));

    const exchangeRates = await this.prisma.zentraExchangeRate.findMany({
      where: {
        date: {
          gte: moment(minDocDate).subtract(7, 'days').toDate(),
          lte: maxDocDate
        }
      },
      orderBy: { date: 'asc' }
    });

    const rateMap = new Map();
    exchangeRates.forEach(r => {
      rateMap.set(moment(r.date).format('YYYY-MM-DD'), Number(r.sellRate));
    });

    const getEffectiveRate = (date: Date) => {
      let current = moment(date);
      for (let i = 0; i < 7; i++) {
        const key = current.format('YYYY-MM-DD');
        if (rateMap.has(key)) return rateMap.get(key);
        current.subtract(1, 'day');
      }
      return exchangeRates.length > 0 ? Number(exchangeRates[0].sellRate) : 1;
    };

    return results.map((item) => {
      const sellRate = getEffectiveRate(item.documentDate);

      let totalAmountPEN = ''
      let taxAmountPEN = ''
      let netAmountPEN = ''
      let detractionAmountPEN = ''
      let amountToPayPEN = ''
      let paidAmountPEN = ''

      if (item.currency.id === CURRENCY.DOLARES) {
        totalAmountPEN = (Number(item.totalAmount) * sellRate).toFixed(2)
        taxAmountPEN = (Number(item.taxAmount) * sellRate).toFixed(2)
        netAmountPEN = (Number(item.netAmount) * sellRate).toFixed(2)
        detractionAmountPEN = (Number(item.detractionAmount) * sellRate).toFixed(2)
        amountToPayPEN = (Number(item.amountToPay) * sellRate).toFixed(2)
        paidAmountPEN = (Number(item.paidAmount) * sellRate).toFixed(2)
      }

      if (item.currency.id === CURRENCY.SOLES) {
        totalAmountPEN = (Number(item.totalAmount)).toFixed(2)
        taxAmountPEN = (Number(item.taxAmount)).toFixed(2)
        netAmountPEN = (Number(item.netAmount)).toFixed(2)
        detractionAmountPEN = (Number(item.detractionAmount)).toFixed(2)
        amountToPayPEN = (Number(item.amountToPay)).toFixed(2)
        paidAmountPEN = (Number(item.paidAmount)).toFixed(2)
      }

      const isFactura = item.documentType.id === DOCUMENT_TYPE.FACTURA;

      let montoTotalSoles = isFactura ? netAmountPEN : totalAmountPEN;
      let montoTotalDolares = (Number(montoTotalSoles) / sellRate).toFixed(2);

      let originCode = 'Clásico';
      if (item.accountability) originCode = item.accountability.code;
      else if (item.pettyCash) originCode = item.pettyCash.code;

      return {
        id: item.id,

        totalAmountPEN: totalAmountPEN,
        taxAmountPEN: taxAmountPEN,
        netAmountPEN: netAmountPEN,
        detractionAmountPEN: detractionAmountPEN,
        amountToPayPEN: amountToPayPEN,
        paidAmountPEN: paidAmountPEN,

        exchangeRateUsed: sellRate,

        code: item.code,
        description: item.description,

        totalAmount: item.totalAmount,
        taxAmount: item.taxAmount,
        netAmount: item.netAmount,
        detractionRate: item.detractionRate,
        detractionAmount: item.detractionAmount,
        amountToPay: item.amountToPay,
        paidAmount: item.paidAmount,

        registeredAt: moment(item.registeredAt).format('DD/MM/YYYY'),
        documentDate: moment(item.documentDate).format('DD/MM/YYYY'),
        expireDate: moment(item.expireDate).format('DD/MM/YYYY'),

        transactionTypeId: item.transactionType.id,
        transactionTypeName: item.transactionType.name,

        documentTypeId: item.documentType.id,
        documentTypeName: item.documentType.name,

        partyId: item.party.id,
        partyName: item.party.name,

        documentStatusId: item.documentStatus.id,
        documentStatusName: item.documentStatus.name,

        budgetItemId: item.budgetItem.id,
        budgetItemName: item.budgetItem
          ? `${item.budgetItem.definition.name}`
          : null,

        projectName: item.budgetItem
          ? `${item.budgetItem.definition.project.name}`
          : null,

        currencyId: item.currency.id,
        currencyName: item.currency.name,

        userId: item.user.id,
        userName: item.user.firstName,

        documentCategoryId: item.documentCategory?.id,
        documentCategoryName: item.documentCategory?.name,


        budgetItemNatureId: item.budgetItem?.definition?.nature?.id || '',
        budgetItemNatureName: item.budgetItem?.definition?.nature?.name || '',

        budgetItemCategoryId: item.budgetItem?.definition?.category?.budgetCategory.id || '',
        budgetItemCategoryName: item.budgetItem?.definition?.category?.budgetCategory.name || '',

        budgetItemSubCategoryId: item.budgetItem?.definition?.category?.id || '',
        budgetItemSubCategoryName: item.budgetItem?.definition?.category?.name || '',

        originCode: originCode,

        montoTotalSoles: montoTotalSoles,
        montoTotalDolares: montoTotalDolares,

      };
    });


  }

  async findByFiltersReportSales(filters: {
    transactionTypeId?: string,
    documentStatusId?: string;
    companyId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { transactionTypeId, documentStatusId, companyId, startDate, endDate } = filters;

    const whereInstallment: any = {
      deletedAt: null,
      installmentStatusId: {
        in: [INSTALLMENT_STATUS.PAGADO, INSTALLMENT_STATUS.PARCIAL]
      }
    };

    const where: any = { deletedAt: null };
    where.documentCategory = { id: { in: [DOCUMENT_CATEGORY.CLASICO] } };
    where.documentType = { id: { notIn: [DOCUMENT_TYPE.DEVOLUCION_USUARIO] } };

    if (startDate || endDate) {
      const dateFilter = {
        ...(startDate && { gte: moment(startDate).startOf('day').toDate() }),
        ...(endDate && { lte: moment(endDate).endOf('day').toDate() }),
      };
      whereInstallment.documentDate = dateFilter;
      where.documentDate = dateFilter;
    }

    if (companyId?.trim()) {
      const companyFilter = { definition: { project: { companyId } } };
      whereInstallment.scheduledIncomeDocument = { document: { budgetItem: companyFilter } };
      where.budgetItem = companyFilter;
    }

    if (documentStatusId?.trim()) where.documentStatus = { id: documentStatusId };
    if (transactionTypeId?.trim()) where.transactionType = { id: transactionTypeId };

    // --- 2. EJECUCIÓN DE CONSULTAS ---
    const [results, installments] = await Promise.all([
      this.prisma.zentraDocument.findMany({
        where,
        include: {
          documentStatus: true,
          transactionType: true,
          documentType: true,
          party: true,
          budgetItem: {
            include: {
              definition: {
                include: {
                  project: true,
                  category: { include: { budgetCategory: true } },
                  nature: true
                }
              },
            }
          },
          currency: true,
          user: true,
          documentCategory: true,
        }
      }),

      this.prisma.zentraInstallment.findMany({
        where: whereInstallment,
        include: {
          installmentStatus: true,
          currency: true,
          scheduledIncomeDocument: {
            include: {
              document: {
                include: {
                  budgetItem: {
                    include: {
                      definition: {
                        include: {
                          project: true,
                          category: { include: { budgetCategory: true } },
                          nature: true
                        }
                      },
                    }
                  },
                  user: true,
                  party: true
                }
              }
            },
          },
          documentType: true,
        }
      })
    ])


    if (results.length === 0 && installments.length === 0) return [];

    // --- 3. OPTIMIZACIÓN DE TIPO DE CAMBIO (Igual que en Expense) ---
    const allDates = [
      ...results.map(r => r.documentDate.getTime()),
      ...installments.map((i: any) => i.documentDate.getTime())
    ];
    const minDocDate = new Date(Math.min(...allDates));
    const maxDocDate = new Date(Math.max(...allDates));

    const exchangeRates = await this.prisma.zentraExchangeRate.findMany({
      where: {
        date: {
          gte: moment(minDocDate).subtract(7, 'days').toDate(),
          lte: maxDocDate
        }
      },
      orderBy: { date: 'asc' }
    });

    const rateMap = new Map();
    exchangeRates.forEach(r => {
      rateMap.set(moment(r.date).format('YYYY-MM-DD'), Number(r.sellRate));
    });

    const getEffectiveRate = (date: Date) => {
      let current = moment(date);
      for (let i = 0; i < 7; i++) {
        const key = current.format('YYYY-MM-DD');
        if (rateMap.has(key)) return rateMap.get(key);
        current.subtract(1, 'day');
      }
      return exchangeRates.length > 0 ? Number(exchangeRates[0].sellRate) : 1;
    };

    const mapItem = (item: any, isInstallment = false) => {
      const sellRate = getEffectiveRate(item.documentDate);

      const itemNetAmount = isInstallment ? item.totalAmount : item.netAmount;
      const itemTaxAmount = isInstallment ? 0 : item.taxAmount;

      let totalAmountPEN = ''
      let taxAmountPEN = ''
      let netAmountPEN = ''
      let detractionAmountPEN = ''
      let amountToPayPEN = ''
      let paidAmountPEN = ''

      if (item.currency.id === CURRENCY.DOLARES) {
        totalAmountPEN = (Number(item.totalAmount) * sellRate).toFixed(2)
        taxAmountPEN = (Number(itemTaxAmount) * sellRate).toFixed(2)
        netAmountPEN = (Number(itemNetAmount) * sellRate).toFixed(2)
        detractionAmountPEN = (Number(isInstallment ? 0 : item.detractionAmount) * sellRate).toFixed(2)
        amountToPayPEN = (Number(item.totalAmount) * sellRate).toFixed(2)
        paidAmountPEN = (Number(item.paidAmount) * sellRate).toFixed(2)
      }

      if (item.currency.id === CURRENCY.SOLES) {
        totalAmountPEN = (Number(item.totalAmount)).toFixed(2)
        taxAmountPEN = (Number(itemTaxAmount)).toFixed(2)
        netAmountPEN = (Number(itemNetAmount)).toFixed(2)
        detractionAmountPEN = (Number(isInstallment ? 0 : item.detractionAmount)).toFixed(2)
        amountToPayPEN = (Number(item.totalAmount)).toFixed(2)
        paidAmountPEN = (Number(item.paidAmount)).toFixed(2)
      }

      const isFactura = item.documentType?.id === DOCUMENT_TYPE.FACTURA;

      let montoTotalSoles = isFactura ? netAmountPEN : totalAmountPEN;
      let montoTotalDolares = (Number(montoTotalSoles) / sellRate).toFixed(2);

      const doc = isInstallment ? item.scheduledIncomeDocument.document : item;

      return {
        id: item.id,

        totalAmountPEN: totalAmountPEN,
        taxAmountPEN: taxAmountPEN,
        netAmountPEN: netAmountPEN,
        detractionAmountPEN: detractionAmountPEN,
        amountToPayPEN: amountToPayPEN,
        paidAmountPEN: item.paidAmount,

        exchangeRateUsed: sellRate,

        montoTotalSoles,
        montoTotalDolares,

        code: item.code,
        description: item.description,
        totalAmount: Number(item.totalAmount),
        taxAmount: Number(itemTaxAmount),
        netAmount: Number(itemNetAmount),
        detractionRate: Number(isInstallment ? 0 : item.detractionRate),
        detractionAmount: Number(isInstallment ? 0 : item.detractionAmount),
        amountToPay: Number(item.totalAmount),
        paidAmount: Number(item.paidAmount),

        rawDate: item.documentDate,
        registeredAt: moment(isInstallment ? item.createdAt : item.registeredAt).format('DD/MM/YYYY'),
        documentDate: moment(item.documentDate).format('DD/MM/YYYY'),

        transactionTypeId: doc.transactionTypeId || null,
        transactionTypeName: doc.transactionType?.name || null,
        documentTypeId: item.documentType?.id || null,
        documentTypeName: item.documentType?.name || 'Sin Documento',
        partyId: doc.party.id,
        partyName: doc.party.name,
        documentStatusId: doc.documentStatusId || '',
        documentStatusName: isInstallment ? item.installmentStatus.name : doc.documentStatus.name,

        budgetItemId: doc.budgetItem?.id,
        budgetItemName: doc.budgetItem?.definition?.name || null,

        projectName: doc.budgetItem?.definition?.project?.name || null,
        currencyId: item.currency.id,
        currencyName: item.currency.name,
        userId: doc.user.id,
        userName: doc.user.firstName,

        originCode: isInstallment ? 'Cuota' : 'Clásico',


        budgetItemNatureId: doc.budgetItem?.definition?.nature?.id || '',
        budgetItemNatureName: doc.budgetItem?.definition?.nature?.name || '',

        budgetItemCategoryId: doc.budgetItem?.definition?.category?.budgetCategory.id || '',
        budgetItemCategoryName: doc.budgetItem?.definition?.category?.budgetCategory.name || '',

        budgetItemSubCategoryId: doc.budgetItem?.definition?.category?.id || '',
        budgetItemSubCategoryName: doc.budgetItem?.definition?.category?.name || '',

      };
    };

    // --- 5. UNIR, ORDENAR Y LIMPIAR ---
    const allResults = [
      ...results.map(i => mapItem(i, false)),
      ...installments.map(i => mapItem(i, true))
    ];

    allResults.sort((a, b) => b.rawDate.getTime() - a.rawDate.getTime());

    return allResults.map(({ rawDate, ...rest }) => rest);
  }



  async validateDuplicate(filters: { code: string; documentDate: string; partyId: string, transactionTypeId: string }) {
    // Normalizamos la fecha para comparar solo el día (YYYY-MM-DD)
    const startOfDay = moment(filters.documentDate).startOf('day').toDate();
    const endOfDay = moment(filters.documentDate).endOf('day').toDate();

    const duplicate = await this.prisma.zentraDocument.findFirst({
      where: {
        code: filters.code.trim(),
        partyId: filters.partyId,
        transactionTypeId: filters.transactionTypeId,
        documentDate: {
          gte: startOfDay,
          lte: endOfDay,
        },
        deletedAt: null, // No contar documentos eliminados
      },
      include: {
        party: true,
        budgetItem: {
          include: {
            definition: {
              include: { project: true }
            }
          }
        },
        user: true
      }
    });

    if (duplicate) {
      return {
        exists: true,
        document: {
          id: duplicate.id,
          code: duplicate.code,
          projectName: duplicate.budgetItem?.definition?.project?.name,
          partyName: duplicate.party?.name,
          totalAmount: duplicate.totalAmount,
          userName: duplicate.user.firstName + ' ' + duplicate.user.lastName,
          documentDate: moment(duplicate.documentDate).format('DD/MM/YYYY')
        }
      };
    }

    return { exists: false };
  }



  // Petty Cash


  async findByDocumentPettyCash(filters: {
    companyId?: string;
    pettyCashId?: string;
  }) {

    const where: any = {
      deletedAt: null,
      documentOriginId: DOCUMENT_ORIGIN.CAJA_CHICA,
      documentTypeId: {
        not: DOCUMENT_TYPE.ADELANTO
      }
    };

    if (filters.pettyCashId?.trim()) {
      where.pettyCashId = filters.pettyCashId;
    } else {
      where.pettyCashId = null;
    }

    if (filters.companyId?.trim()) {
      where.budgetItem = {
        definition: {
          project: {
            companyId: filters.companyId,
          }
        },
      };
    }

    const results = await this.prisma.zentraDocument.findMany({
      where,
      orderBy: { documentDate: 'desc' },
      include: {
        party: true,
        documentType: true,
        budgetItem: {
          include: {
            definition: {
              include: {
                project: true
              }
            }
          }
        },
        user: true,
        documentStatus: true,
        pettyCash: true,

      },
    });

    return results.map((doc) => {
      return {
        id: doc.id,
        documentDate: moment(doc.documentDate).format("DD/MM/YYYY"),
        documentStatusName: doc.documentStatus.name,
        userName: doc.user.firstName + ' ' + doc.user.lastName,
        budgetItemName: doc.budgetItem.definition.name,
        projectName: doc.budgetItem.definition.project.name,
        code: doc.code,
        documentTypeName: doc.documentType.name,
        partyId: doc.party.id,
        partyName: doc.party.name,
        description: doc.description,

        totalAmount: doc.totalAmount,
        taxAmount: doc.taxAmount,
        netAmount: doc.netAmount,
        detractionRate: doc.detractionRate,
        detractionAmount: doc.detractionAmount,
        amountToPay: doc.amountToPay,
        paidAmount: doc.paidAmount,


      };
    });
  }


  async getSalesMatrixReport(projectIds: string[]) {

    const documents = await this.prisma.zentraDocument.findMany({
      where: {
        documentCategoryId: DOCUMENT_CATEGORY.CRONOGRAMA,
        budgetItem: {
          definition: {
            projectId: { in: projectIds }
          }
        },
        scheduledIncomeDocuments: {
          some: {
            transactionNatureId: TRANSACTION_NATURE.VENTA
          }
        },

        deletedAt: null
      },
      include: {
        currency: true,
        budgetItem: {
          include: {
            definition: {
              include: {
                project: true
              }
            }
          }
        }
      }
    });

    if (documents.length === 0) return [];

    const dates = documents.map(d => d.documentDate.getTime());

    const exchangeRates = await this.prisma.zentraExchangeRate.findMany({
      where: {
        date: {
          gte: moment(Math.min(...dates)).subtract(7, 'days').toDate(),
          lte: new Date(Math.max(...dates))
        }
      },
      orderBy: { date: 'asc' }
    });

    const rateMap = new Map();
    exchangeRates.forEach(r => rateMap.set(moment(r.date).format('YYYY-MM-DD'), Number(r.sellRate)));

    const getRate = (date: Date) => {
      let curr = moment(date);
      for (let i = 0; i < 7; i++) {
        const k = curr.format('YYYY-MM-DD');
        if (rateMap.has(k)) return rateMap.get(k);
        curr.subtract(1, 'days');
      }
      return 1;
    };

    const matrix: any = {};

    documents.forEach(doc => {
      const pId = doc.budgetItem.definition.project.id;
      const pName = doc.budgetItem.definition.project.name;
      const year = moment(doc.documentDate).year();
      const month = moment(doc.documentDate).month();
      const rate = getRate(doc.documentDate);

      const amountInUsd = doc.currency.id === CURRENCY.SOLES
        ? Number(doc.amountToPay) / rate
        : Number(doc.amountToPay);

      if (!matrix[pId]) matrix[pId] = { projectName: pName, years: {} };
      if (!matrix[pId].years[year]) matrix[pId].years[year] = new Array(12).fill(0);

      matrix[pId].years[year][month] += amountInUsd;
    });


    const reportArray: any = [];
    const totalSummary: any = { projectName: 'Acumulado', years: {} };

    Object.values(matrix).forEach((project: any) => {
      Object.keys(project.years).forEach(year => {
        const monthArray = project.years[year];
        const yearlyTotal = monthArray.reduce((acc: number, val: number) => acc + val, 0);

        const fullYearRow = [...monthArray, yearlyTotal];

        if (!totalSummary.years[year]) {
          totalSummary.years[year] = new Array(13).fill(0);
        }

        fullYearRow.forEach((amount, index) => {
          totalSummary.years[year][index] += amount;
        });

        project.years[year] = fullYearRow;
      });
      reportArray.push(project);
    });

    const formatRow = (arr: number[]) => arr.map(val => Number(val.toFixed(2)));

    reportArray.forEach((project: any) => {
      Object.keys(project.years).forEach(year => {
        project.years[year] = formatRow(project.years[year]);
      });
    });

    Object.keys(totalSummary.years).forEach(year => {
      totalSummary.years[year] = formatRow(totalSummary.years[year]);
    });

    return [totalSummary, ...reportArray];
  }

  async getLotSalesMatrixReport(projectIds: string[]) {

    const documents = await this.prisma.zentraDocument.findMany({
      where: {
        documentCategoryId: DOCUMENT_CATEGORY.CRONOGRAMA,
        budgetItem: {
          definition: {
            projectId: { in: projectIds }
          }
        },
        scheduledIncomeDocuments: {
          some: {
            transactionNatureId: TRANSACTION_NATURE.VENTA,
            saleTypeId: {
              in: [SALE_TYPE.LOTE, SALE_TYPE.LOTE_COCHERA]
            },
          }
        },

        deletedAt: null
      },
      include: {
        budgetItem: {
          include: {
            definition: {
              include: {
                project: true
              }
            }
          }
        }
      }
    });

    if (documents.length === 0) return [];

    // Eliminamos la lógica de ExchangeRates ya que ahora contamos unidades (lotes),
    // por lo que el tipo de cambio ya no es necesario.

    const matrix: any = {};

    documents.forEach(doc => {
      const pId = doc.budgetItem.definition.project.id;
      const pName = doc.budgetItem.definition.project.name;

      // Usamos UTC para evitar desfases en el conteo mensual
      const date = moment.utc(doc.documentDate);
      const year = date.year();
      const month = date.month();

      if (!matrix[pId]) matrix[pId] = { projectName: pName, years: {} };
      if (!matrix[pId].years[year]) matrix[pId].years[year] = new Array(12).fill(0);

      // En lugar de sumar monto, sumamos 1 unidad (un lote vendido)
      matrix[pId].years[year][month] += 1;
    });

    const reportArray: any = [];
    const totalSummary: any = { projectName: 'Acumulado', years: {} };

    Object.values(matrix).forEach((project: any) => {
      Object.keys(project.years).forEach(year => {
        const monthArray = project.years[year];
        const yearlyTotal = monthArray.reduce((acc: number, val: number) => acc + val, 0);

        const fullYearRow = [...monthArray, yearlyTotal];

        if (!totalSummary.years[year]) {
          totalSummary.years[year] = new Array(13).fill(0);
        }

        fullYearRow.forEach((count, index) => {
          totalSummary.years[year][index] += count;
        });

        project.years[year] = fullYearRow;
      });
      reportArray.push(project);
    });

    // Nota: No es estrictamente necesario formatRow (toFixed) porque son enteros,
    // pero lo mantenemos si deseas asegurar que el formato de salida sea siempre numérico.
    const finalizeNumbers = (arr: number[]) => arr.map(val => Math.floor(val));

    reportArray.forEach((project: any) => {
      Object.keys(project.years).forEach(year => {
        project.years[year] = finalizeNumbers(project.years[year]);
      });
    });

    Object.keys(totalSummary.years).forEach(year => {
      totalSummary.years[year] = finalizeNumbers(totalSummary.years[year]);
    });

    return [totalSummary, ...reportArray];
  }


  async findAttachmentsByDocumentId(documentId: string) {
    const document = await this.prisma.zentraDocument.findFirst({
      where: {
        id: documentId,
        deletedAt: null,
      },
      select: {
        id: true,
        code: true,
        description: true,
        files: {
          where: { deletedAt: null },
          select: {
            id: true,
            fileName: true,
            fileUrl: true,
            createdAt: true,
          },
        },
        movements: {
          where: { deletedAt: null },
          select: {
            id: true,
            code: true,
            description: true,
            paymentDate: true,
            files: {
              where: { deletedAt: null },
              select: {
                id: true,
                fileName: true,
                fileUrl: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });

    // Validamos si el documento existe
    if (!document) {
      throw new NotFoundException(`El documento con ID ${documentId} no existe o fue eliminado.`);
    }

    // 2. Estructuramos la respuesta de forma limpia para el asesor
    const documentFiles = document.files.map(file => ({
      id: file.id,
      fileName: file.fileName,
      fileUrl: file.fileUrl,
      uploadedAt: file.createdAt,
      source: 'Documento Principal',
      sourceInfo: document.code || 'S/N'
    }));

    // Aplanamos y estructuramos los archivos de los movimientos
    const movementFiles = document.movements.flatMap(movement =>
      movement.files.map(file => ({
        id: file.id,
        fileName: file.fileName,
        fileUrl: file.fileUrl,
        uploadedAt: file.createdAt,
        source: 'Movimiento (Pago)',
        sourceInfo: `Mvto: ${movement.code || 'S/N'} - ${movement.description || ''}`
      }))
    );

    return {
      documentId: document.id,
      documentCode: document.code,
      totalFilesCount: documentFiles.length + movementFiles.length,
      attachments: [...documentFiles, ...movementFiles]
    };
  }


}
