import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { CreateZentraMovementDto } from './dto/create-zentra-movement.dto';
import { UpdateZentraMovementDto } from './dto/update-zentra-movement.dto';
import { ZentraExchangeRateService } from '../../zentra-master/zentra-exchange-rate/zentra-exchange-rate.service';
import * as moment from 'moment';

import { TRANSACTION_TYPE, PETTY_CASH_STATUS, CURRENCY, BUDGET_NATURE, PARTY_DOCUMENT_HIERARCHY, PAYMENT_CATEGORY, ACCOUNTABILITY_STATUS, DOCUMENT_CATEGORY, DOCUMENT_TYPE, VISIBIILITY } from 'src/shared/constants/app.constants';


@Injectable()
export class ZentraMovementService {
  constructor(
    private prisma: PrismaService,
    private zentraExchangeRateService: ZentraExchangeRateService
  ) { }

  private includeRelations = {
    movementStatus: true,
    document: {
      include: {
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
        documentType: true,
        currency: true,

        budgetItem: {
          include: {
            definition: {
              include: {
                project: true
              },
            },
          },
        },
      },
    },
    transactionType: true,
    movementCategory: true,
    budgetItem: {
      include: {
        definition: {
          include: {
            project: true,
            category: {
              include: {
                budgetCategory: true,
              }
            },
            nature: true,
          },
        },
        currency: true,
      },
    },
    bankAccount: {
      include: {
        bank: true,
        currency: true,
      },
    },
    exchangeRate: true,
    installment: {
      include: {
        currency: true,
        documentType: true,
      },
    },
    paymentCategory: true
  };

  private calculateAmounts(
    transactionTypeId: string,
    currencyId: string,
    amount: number,
    exchangeRate: number
  ) {
    const isEntry = transactionTypeId === TRANSACTION_TYPE.ENTRY;
    const isExit = transactionTypeId === TRANSACTION_TYPE.EXIT;
    const factor = isEntry ? 1 : isExit ? -1 : 0;

    if (factor === 0) throw new Error('Tipo de transacción no válido');

    const executedAmount = factor * amount;
    const executedSoles =
      currencyId === CURRENCY.SOLES ? amount : amount * exchangeRate;
    const executedDolares =
      currencyId === CURRENCY.DOLARES ? amount : amount / exchangeRate;

    return {
      factor,
      executedAmount,
      executedSoles: factor * Number(executedSoles.toFixed(3)),
      executedDolares: factor * Number(executedDolares.toFixed(3)),
    };
  }

  private async adjustBalances(
    tx: any,
    bankAccountId: string,
    budgetItemId: string,
    executedAmount: number,
    executedSoles: number,
    executedDolares: number
  ) {
    await tx.zentraBankAccount.update({
      where: { id: bankAccountId },
      data: { amount: { increment: executedAmount } },
    });

    await tx.zentraBudgetItem.update({
      where: { id: budgetItemId },
      data: {
        executedAmount: { increment: executedAmount },
        executedSoles: { increment: executedSoles },
        executedDolares: { increment: executedDolares },
      },
    });
  }

  private async reverseBalances(
    tx: any,
    bankAccountId: string,
    budgetItemId: string,
    executedAmount: number,
    executedSoles: number,
    executedDolares: number
  ) {
    return this.adjustBalances(
      tx,
      bankAccountId,
      budgetItemId,
      -executedAmount,
      -executedSoles,
      -executedDolares
    );
  }

  private async getBankAccountCurrency(
    prismaOrTx: any,
    bankAccountId: string
  ) {
    const account = await prismaOrTx.zentraBankAccount.findUnique({
      where: { id: bankAccountId },
      select: { currencyId: true },
    });

    if (!account) {
      throw new Error("Cuenta bancaria no encontrada");
    }

    return account.currencyId;
  }

  private formatMovement(item: any) {
    const principalDoc = item.document?.party?.partyDocuments?.[0];

    const inst = item.installment;
    const doc = item.document;

    const useDocType = inst?.scheduledDebtDocumentId != null;


    return {
      id: item.id,
      code: item.code,
      description: item.description,
      amount: item.amount,

      autorizeDate: moment(item.autorizeDate).format('DD/MM/YYYY'),
      generateDate: moment(item.generateDate).format('DD/MM/YYYY'),
      paymentDate: moment(item.paymentDate).format('DD/MM/YYYY'),

      documentId: item.document.id,
      documentDetractionAmount: item.document.detractionAmount,
      documentTaxAmount: item.document.taxAmount,
      documentCode: inst?.code || doc?.code || 'Sin definir',
      documentDescription: inst?.description || doc?.description || 'Sin definir',
      documentDate: moment(inst?.documentDate ?? doc.documentDate).format('DD/MM/YYYY'),

      documentTypeId: useDocType
        ? doc.documentType?.id
        : (inst?.documentType?.id ?? doc.documentType?.id),

      documentType: useDocType
        ? doc.documentType?.name
        : (inst?.documentType?.name ?? doc.documentType?.name),

      documentAmountToPay: inst?.totalAmount ?? doc.amountToPay,
      documentCurrency: inst?.currency?.name ?? doc?.currency?.name,
      documentProjectName: doc?.budgetItem?.definition?.project?.name,
      documentBudgetItemName: doc?.budgetItem?.definition?.name,


      transactionTypeId: item.transactionType.id,
      transactionTypeName: item.transactionType.name,

      movementCategoryId: item.movementCategory.id,
      movementCategoryName: item.movementCategory.name,

      partyId: item.document.party.id,
      partyName: item.document.party.name,
      partyDocument: principalDoc?.document ?? '', 

      movementStatusId: item.movementStatus.id,
      movementStatusName: item.movementStatus.name,

      budgetItemId: item.budgetItem?.id,
      budgetItemName: item.budgetItem
        ? `${item.budgetItem.definition.name}`
        : null,
      budgetSubCategoryName: item.budgetItem
        ? `${item.budgetItem.definition.category.name}`
        : null,
      budgetCategoryName: item.budgetItem
        ? `${item.budgetItem.definition.category.budgetCategory.name}`
        : null,

      budgetNatureId: item.budgetItem
        ? `${item.budgetItem.definition.nature.id}`
        : null,
      budgetNatureName: item.budgetItem
        ? `${item.budgetItem.definition.nature.name}`
        : null,

      projectName: item.budgetItem.definition.project.name,

      bankAccountId: item.bankAccount.id,
      bankAccountName: item.bankAccount.bank.name,
      bankAccountCurrencyId: item.bankAccount.currency.id,
      bankAccountCurrency: item.bankAccount.currency.name,
      bankAccountComplete: item.bankAccount.bank.name + ' - ' + item.bankAccount.currency.name,

      installmentId: !item.installment?.id ? '' : item.installment?.id,
      installmentCuota: !item.installment?.letra ? '' : 'Cuota: ' + item.installment?.letra,

      paymentCategoryId: !item.paymentCategory?.id ? '' : item.paymentCategory?.id,
      paymentCategoryName: !item.paymentCategory?.name ? '' : '' + item.paymentCategory?.name,


      documentUrl: item.documentUrl,
      documentName: item.documentName,

      executedAmount: item.executedAmount,
      executedSoles: item.executedSoles,
      executedDolares: item.executedDolares,

      idFirebase: !item.idFirebase ? '' : item.idFirebase,
      fromTelecredito: item.fromTelecredito ?? false,

      exchangeRateNumber: Number((item.exchangeRate.buyRate)),
      exchangeRateId: item.exchangeRate.id

    };
  }

  private formatMovementSummary(item: any) {

    const principalDoc = item.document?.party?.partyDocuments?.[0];


    const accountabilityCode = item.document?.accountability?.code || '';
    const pettyCashCode = item.document?.pettyCash?.code || '';

    const inst = item.installment;
    const doc = item.document;

    let originCode = 'Clásico'

    if (accountabilityCode) {
      originCode = accountabilityCode
    }

    if (pettyCashCode) {
      originCode = pettyCashCode
    }


    return {
      id: item.id,
      code: item.code,
      description: item.description,
      paymentDate: moment(item.paymentDate).format('DD/MM/YYYY'),

      amount: Number(item.amount || 0),

      executedAmount: Math.abs(Number(item.executedAmount || 0)),
      executedSoles: Math.abs(Number(item.executedSoles || 0)),
      executedDolares: Math.abs(Number(item.executedDolares || 0)),

      natureId: item.budgetItem?.definition?.nature?.id,
      NatureName: item.budgetItem?.definition?.nature?.name || 'Sin definir',

      transactionTypeId: item.transactionType?.id,
      transactionTypeName: item.transactionType?.name,

      partyId: item.document?.party?.id,
      partyName: item.document?.party?.name,
      partyDocument: principalDoc?.document ?? '',

      documentUrl: item.documentUrl || '',
      fromTelecredito: item.fromTelecredito ?? false,

      originCode: originCode,

      // extras
      documentDate: moment(inst?.documentDate ?? doc.documentDate).format('DD/MM/YYYY'),
      documentTypeId: inst?.documentType?.id ?? doc.documentType?.id,
      documentType: inst?.documentType?.name ?? doc.documentType?.name,
      documentAmountToPay: inst?.totalAmount ?? doc.amountToPay,

      documentCode: inst?.code || doc?.code || 'Sin definir',
      documentDescription: inst?.description || doc?.description || 'Sin definir',

      bankAccountId: item.bankAccount.id,
      bankAccountName: item.bankAccount.bank.name,
      bankAccountCurrencyId: item.bankAccount.currency.id,
      bankAccountCurrency: item.bankAccount.currency.name,
      bankAccountComplete: item.bankAccount.bank.name + ' - ' + item.bankAccount.currency.name,

      movementCategoryId: item.movementCategory.id,
      movementCategoryName: item.movementCategory.name,

      projectName: item.budgetItem.definition.project.name,

      budgetItemId: item.budgetItem?.id,
      budgetItemName: item.budgetItem
        ? `${item.budgetItem.definition.name}`
        : null,
      budgetSubCategoryName: item.budgetItem
        ? `${item.budgetItem.definition.category.name}`
        : null,
      budgetCategoryName: item.budgetItem
        ? `${item.budgetItem.definition.category.budgetCategory.name}`
        : null,

      budgetNatureId: item.budgetItem
        ? `${item.budgetItem.definition.nature.id}`
        : null,
      budgetNatureName: item.budgetItem
        ? `${item.budgetItem.definition.nature.name}`
        : null,

      exchangeRateNumber: Number((item.exchangeRate.buyRate)),
      exchangeRateId: item.exchangeRate.id


    };
  }


  async create(createDto: CreateZentraMovementDto) {
    const movementDate = moment(createDto.paymentDate || new Date())
      .startOf('day')
      .toDate();

    return this.prisma.$transaction(async (tx) => {

      const bankAccountCurrency = await this.getBankAccountCurrency(
        tx,
        createDto.bankAccountId
      );

      const exchangeRate = await this.zentraExchangeRateService.getOrFetchRate(movementDate);

      const {
        movementStatusId,
        documentId,
        transactionTypeId,
        movementCategoryId,
        budgetItemId,
        bankAccountId,
        installmentId = null,
        paymentCategoryId = PAYMENT_CATEGORY.REGULAR,
        autorizeDate,
        generateDate,
        paymentDate,
        code,
        description,
        amount,
        documentUrl = '',
        documentName = '',
        idFirebase = '',
        fromTelecredito = false,
      } = createDto;

      // Calcular montos ejecutados
      const { executedAmount, executedSoles, executedDolares } =
        this.calculateAmounts(
          transactionTypeId,
          bankAccountCurrency,
          Number(amount),
          Number(exchangeRate.buyRate)
        );

      const movement = await tx.zentraMovement.create({
        data: {
          executedAmount,
          executedSoles,
          executedDolares,
          amount: Number(amount),
          autorizeDate,
          generateDate,
          paymentDate,
          code,
          description,
          idFirebase,
          documentUrl,
          documentName,
          fromTelecredito,
          movementStatus: { connect: { id: movementStatusId } },
          document: { connect: { id: documentId } },
          transactionType: { connect: { id: transactionTypeId } },
          movementCategory: { connect: { id: movementCategoryId } },
          budgetItem: { connect: { id: budgetItemId } },
          bankAccount: { connect: { id: bankAccountId } },
          exchangeRate: { connect: { id: exchangeRate.id } },
          installment: installmentId ? { connect: { id: installmentId } } : undefined,
          paymentCategory: paymentCategoryId ? { connect: { id: paymentCategoryId } } : undefined,
        },
        select: { id: true }, // 👈 solo devolvemos el id
      });

      // Ajustar saldos
      await this.adjustBalances(
        tx,
        bankAccountId,
        budgetItemId,
        executedAmount,
        executedSoles,
        executedDolares
      );

      return movement;
    }, {
      timeout: 20000, // Aumentar timeout para operaciones largas
      maxWait: 15000, // Tiempo máximo de espera para adquirir la transacción
    });
  }

  async findAll(): Promise<any[]> {
    const results = await this.prisma.zentraMovement.findMany({
      where: { deletedAt: null },
      include: this.includeRelations,
    });
    return results.map(this.formatMovement);
  }

  async findOne(id: string) {
    return this.prisma.zentraMovement.findUnique({
      where: { id, deletedAt: null },
      include: {
        installment: true
      },
    });
  }

  async updateSimple(id: string, updateDto: any) {
    await this.prisma.zentraMovement.update({
      where: { id },
      data: {
        ...updateDto
      },
    });

    return {
      id: id
    }
  }

  async update(id: string, updateDto: UpdateZentraMovementDto) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.zentraMovement.findUnique({ where: { id } });

      if (!existing) throw new Error('Movimiento no encontrado');

      // Revertir balances
      await this.reverseBalances(
        tx,
        existing.bankAccountId,
        existing.budgetItemId,
        Number(existing.executedAmount),
        Number(existing.executedSoles),
        Number(existing.executedDolares)
      );

      const bankAccountCurrency = await this.getBankAccountCurrency(
        tx, // ✅ usar el mismo `tx`
        updateDto.bankAccountId ?? existing.bankAccountId
      );

      const movementDate = moment(updateDto.paymentDate || new Date())
        .startOf('day')
        .toDate();

      const exchangeRate = await this.zentraExchangeRateService.getOrFetchRate(movementDate);

      // Nuevos montos
      const { executedAmount, executedSoles, executedDolares } =
        this.calculateAmounts(
          updateDto.transactionTypeId ?? existing.transactionTypeId,
          bankAccountCurrency,
          Number(updateDto.amount ?? existing.amount),
          Number(exchangeRate.buyRate)
        );

      // Actualizar movimiento
      const updated = await tx.zentraMovement.update({
        where: { id },
        data: {
          code: updateDto.code ?? existing.code,
          description: updateDto.description ?? existing.description,
          amount: Number(updateDto.amount ?? existing.amount),
          paymentDate: updateDto.paymentDate ?? existing.paymentDate,
          transactionTypeId:
            updateDto.transactionTypeId ?? existing.transactionTypeId,
          bankAccountId: updateDto.bankAccountId ?? existing.bankAccountId,
          budgetItemId: updateDto.budgetItemId ?? existing.budgetItemId,
          documentId: updateDto.documentId ?? existing.documentId,
          installmentId: updateDto.installmentId ?? existing.installmentId,
          paymentCategoryId: updateDto.paymentCategoryId ?? existing.paymentCategoryId,
          idFirebase: updateDto.idFirebase ?? existing.idFirebase,
          documentUrl: updateDto.documentUrl ?? existing.documentUrl,
          documentName: updateDto.documentName ?? existing.documentName,
          executedAmount,
          executedSoles,
          executedDolares,
          fromTelecredito: updateDto.fromTelecredito ?? existing.fromTelecredito,
          exchangeRateId: exchangeRate.id
        },
      });

      // Ajustar balances con los nuevos valores
      await this.adjustBalances(
        tx,
        updated.bankAccountId,
        updated.budgetItemId,
        executedAmount,
        executedSoles,
        executedDolares
      );

      return updated;
    }, {
      timeout: 20000, // Aumentar timeout para operaciones largas
      maxWait: 15000, // Tiempo máximo de espera para adquirir la transacción
    });
  }

  async updateExchangeRate(id: string, updateDto: any) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.zentraMovement.findUnique({ where: { id } });

      if (!existing) throw new Error('Movimiento no encontrado');

      // Revertir balances
      await this.reverseBalances(
        tx,
        existing.bankAccountId,
        existing.budgetItemId,
        Number(existing.executedAmount),
        Number(existing.executedSoles),
        Number(existing.executedDolares)
      );

      // Nuevos montos
      const executedAmount = Number(updateDto.executedAmount);
      const executedSoles = Number(updateDto.executedSoles);
      const executedDolares = Number(updateDto.executedDolares);

      // Actualizar movimiento
      const updated = await tx.zentraMovement.update({
        where: { id },
        data: {
          amount: Number(updateDto.amount),
          executedAmount,
          executedSoles,
          executedDolares,
        },
      });

      // Ajustar balances con los nuevos valores
      await this.adjustBalances(
        tx,
        updated.bankAccountId,
        updated.budgetItemId,
        executedAmount,
        executedSoles,
        executedDolares
      );

      return updated;
    }, {
      timeout: 20000, // Aumentar timeout para operaciones largas
      maxWait: 15000, // Tiempo máximo de espera para adquirir la transacción
    });
  }

  async remove(id: string) {
    return this.prisma.$transaction(async (tx) => {
      const movement = await tx.zentraMovement.findUnique({
        where: { id },
        include: { bankAccount: true, budgetItem: true },
      });

      if (!movement) throw new Error('Movimiento no encontrado');

      await this.reverseBalances(
        tx,
        movement.bankAccountId,
        movement.budgetItemId,
        Number(movement.executedAmount),
        Number(movement.executedSoles),
        Number(movement.executedDolares)
      );

      return tx.zentraMovement.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

    }, {
      timeout: 20000, // Aumentar timeout para operaciones largas
      maxWait: 15000, // Tiempo máximo de espera para adquirir la transacción
    });
  }

  async restore(id: string) {
    return this.prisma.zentraMovement.update({
      where: { id },
      data: { deletedAt: null },
    });
  }

  async findByBudgetItem(budgetItemId: string) {
    const results = await this.prisma.zentraMovement.findMany({
      where: { budgetItemId, deletedAt: null },
      include: this.includeRelations,
      orderBy: { paymentDate: 'desc' },
    });
    return results.map(this.formatMovement);
  }

  async findByCurrency(currencyId: string) {
    const results = await this.prisma.zentraMovement.findMany({
      where: { bankAccount: { currencyId }, deletedAt: null },
      include: this.includeRelations,
      orderBy: { createdAt: 'desc' },
    });
    return results.map(this.formatMovement);
  }

  async findByBudgetItemAndCurrency(budgetItemId: string, currencyId: string) {
    const results = await this.prisma.zentraMovement.findMany({
      where: { budgetItemId, bankAccount: { currencyId }, deletedAt: null },
      include: this.includeRelations,
      orderBy: { createdAt: 'desc' },
    });
    return results.map(this.formatMovement);
  }

  async findByInstallmentSimple(installmentId: string) {
    return this.prisma.zentraMovement.findMany({
      where: { installmentId, deletedAt: null },
      select: {
        executedSoles: true,
        executedDolares: true,
        paymentDate: true, // si realmente necesitas ordenar
      },
    });
  }

  async findByInstallment(installmentId: string) {
    const results = await this.prisma.zentraMovement.findMany({
      where: { installmentId, deletedAt: null },
      include: this.includeRelations,
      orderBy: { paymentDate: 'desc' },
    });
    return results.map(this.formatMovement);
  }

  async findByDocumentSimple(documentId: string) {
    return this.prisma.zentraMovement.findMany({
      where: { documentId, deletedAt: null },
      select: {
        executedSoles: true,
        executedDolares: true,
        paymentDate: true,
        transactionTypeId: true,
      },
    });
  }

  async findByDocument(documentId: string) {
    const results = await this.prisma.zentraMovement.findMany({
      where: { documentId, deletedAt: null },
      include: this.includeRelations,
      orderBy: { paymentDate: 'desc' },
    });
    return results.map(this.formatMovement);
  }

  async findByFilters(filters: {
    companyId?: string;
    projectId?: string;
    bankAccountId?: string,
    partyId?: string;
    budgetItemId?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const { companyId, projectId, partyId, bankAccountId, budgetItemId, startDate, endDate } = filters;

    const where: any = {
      deletedAt: null,
    };

    if (startDate || endDate) {
      where.paymentDate = {};
      if (startDate) {
        where.paymentDate.gte = moment(startDate).startOf('day').toDate();
      }
      if (endDate) {
        where.paymentDate.lte = moment(endDate).endOf('day').toDate();
      }
    }

    if (budgetItemId && budgetItemId.trim() !== '') {
      where.budgetItem = { id: budgetItemId };
    }

    if (projectId && projectId.trim() !== '') {
      where.budgetItem = {
        ...(where.budgetItem || {}),
        definition: {
          ...(where.budgetItem?.definition || {}),
          projectId: projectId,
        },
      };
    }

    if (companyId && companyId.trim() !== '') {
      where.budgetItem = {
        ...(where.budgetItem || {}),
        definition: {
          ...(where.budgetItem?.definition || {}),
          project: {
            companyId
          }
        },
      };
    }

    if (bankAccountId && bankAccountId.trim() !== '') {
      where.bankAccount = {
        deletedAt: null,
        id: bankAccountId
      };
    } else {
      where.bankAccount = {
        deletedAt: null
      };
    }

    if (partyId && partyId.trim() !== '') {
      where.document = {
        partyId
      }
    }

    const results = await this.prisma.zentraMovement.findMany({
      where,
      include: this.includeRelations,
      orderBy: {
        paymentDate: 'desc',
      },
    });

    const bankSummary: Record<string, { bankAccountName: string, entry: number, exit: number, balance: number }> = {};

    for (const item of results) {
      const accountId = item.bankAccount.id;

      if (!bankSummary[accountId]) {
        bankSummary[accountId] = {
          bankAccountName: `${item.bankAccount.bank.name} - ${item.bankAccount.currency.name}`,
          entry: 0,
          exit: 0,
          balance: 0,
        };
      }

      if (item.transactionType.id === TRANSACTION_TYPE.ENTRY) {
        bankSummary[accountId].entry += Number(item.amount);
        bankSummary[accountId].balance += Number(item.amount);
      } else if (item.transactionType.id === TRANSACTION_TYPE.EXIT) {
        bankSummary[accountId].exit += Number(item.amount);
        bankSummary[accountId].balance -= Number(item.amount);
      }
    }

    return {
      movements: results.map(item => this.formatMovement(item)),
      bankSummary: Object.values(bankSummary),
    };

  }

  async findByFiltersAllBudgetItem(filters: {
    budgetItemId?: string;
    startDate?: string;
    endDate?: string;
    projectId?: string;
  }) {
    const { projectId, budgetItemId, startDate, endDate } = filters;

    const where: any = {
      deletedAt: null,
    };

    if (startDate || endDate) {
      where.paymentDate = {};
      if (startDate) {
        where.paymentDate.gte = moment(startDate).startOf('day').toDate();
      }
      if (endDate) {
        where.paymentDate.lte = moment(endDate).endOf('day').toDate();
      }
    }

    if (budgetItemId && budgetItemId.trim() !== '') {
      where.budgetItem = { id: budgetItemId };
    }
    else if (projectId && projectId.trim() !== '') {
      where.budgetItem = {
        definition: {
          projectId: projectId,
          visibilityId: VISIBIILITY.VISIBLE
        }
      };
    }

    const results = await this.prisma.zentraMovement.findMany({
      where,
      include: this.includeRelations,
      orderBy: {
        paymentDate: 'desc',
      },
    });

    const bankSummary: Record<string, { id: string, bankAccountName: string, entry: number, exit: number, balance: number }> = {};

    for (const item of results) {
      const accountId = item.bankAccount.id;

      if (!bankSummary[accountId]) {
        bankSummary[accountId] = {
          bankAccountName: `${item.bankAccount.bank.name} - ${item.bankAccount.currency.name}`,
          entry: 0,
          exit: 0,
          balance: 0,
          id: item.bankAccount.id,
        };
      }

      if (item.transactionType.id === TRANSACTION_TYPE.ENTRY) {
        bankSummary[accountId].entry += Number(item.amount);
        bankSummary[accountId].balance += Number(item.amount);
      } else if (item.transactionType.id === TRANSACTION_TYPE.EXIT) {
        bankSummary[accountId].exit += Number(item.amount);
        bankSummary[accountId].balance -= Number(item.amount);
      }
    }

    return {
      movements: results.map(item => this.formatMovement(item)),
      bankSummary: Object.values(bankSummary),
    };

  }


  private async getMovementsInRange(projectId: string, start: Date, end: Date) {
    return this.prisma.zentraMovement.findMany({
      where: {
        deletedAt: null,
        paymentDate: {
          gte: start,
          lte: end,
        },
        budgetItem: {
          definition: {
            projectId,
          },
        },
      },
      include: {
        exchangeRate: true,
        movementCategory: true,
        document: {
          include: {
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
            documentCategory: true,
            documentType: true,
            accountability: {
              include: {
                accountabilityStatus: true,
              }
            },
            pettyCash: {
              include: {
                pettyCashStatus: true,
              }
            },
          }
        },
        installment: {
          include: {
            currency: true,
            documentType: true,
          },
        },
        budgetItem: {
          include: {
            definition: {
              include: {
                project: true,
                category: {
                  include: {
                    budgetCategory: true,
                  }
                },
                nature: true,
              },
            },
            currency: true,
          },
        },
        transactionType: true,
        bankAccount: {
          include: {
            currency: true,
            bank: true,
          }
        }
      },
      orderBy: {
        paymentDate: 'desc',
      },
    });


  }

  private classifyMovements(movements: any[]) {
    const ingresos: typeof movements = [];
    const gastos: typeof movements = [];

    for (const mov of movements) {
      const natureId = mov.budgetItem.definition.natureId;

      if (natureId === BUDGET_NATURE.INGRESO) {
        ingresos.push(mov);
      } else if (
        natureId === BUDGET_NATURE.GASTO ||
        natureId === BUDGET_NATURE.COSTO_DIRECTO ||
        natureId === BUDGET_NATURE.RENDICION_CUENTA
      ) {
        gastos.push(mov);
      }
    }

    return { ingresos, gastos };
  }

  private sumMovements(
    arr: any[],
    key: 'ingresos' | 'gastos',
    result: any
  ) {
    arr.forEach((mov) => {
      let amount = Number(mov.executedDolares) || 0;
      if (mov.transactionType.id === TRANSACTION_TYPE.EXIT && key === 'ingresos') {
        amount = -amount;
      }

      if (Array.isArray(result)) {
        // caso anual
        const month = mov.paymentDate.getMonth(); // 0 = enero
        result[month][key] += amount;
      } else {
        // caso mensual
        result[key] += amount;
      }
    });
  }

  async getYearlyProfitability(projectId: string) {
    const startOfYear = moment().startOf('year').toDate();
    const endOfYear = moment().endOf('year').toDate();

    const movements = await this.getMovementsInRange(projectId, startOfYear, endOfYear);
    const { ingresos, gastos } = this.classifyMovements(movements);

    const result = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      ingresos: 0,
      gastos: 0,
    }));

    this.sumMovements(ingresos, 'ingresos', result);
    this.sumMovements(gastos, 'gastos', result);

    return result;
  }


  async getMonthlyProfitability(projectId: string, month: number, year: number) {
    const startOfMonth = moment({ year, month }).startOf('month').toDate();
    const endOfMonth = moment({ year, month }).endOf('month').toDate();

    const allMovements = await this.getMovementsInRange(projectId, startOfMonth, endOfMonth);

    const ingresosMap = new Map<string, any>();
    const gastosMap = new Map<string, any>();

    for (const mov of allMovements) {
      const natureId = mov.budgetItem.definition.natureId;
      const transactionTypeId = mov.transactionType.id;
      const documentTypeId = mov.document?.documentType.id;

      const esDocumentoValido = [
        DOCUMENT_TYPE.DEVOLUCION_USUARIO,
        DOCUMENT_TYPE.REEMBOLSO
      ].includes(documentTypeId);

      const esNaturalezaValida = [
        BUDGET_NATURE.EXTORNO,
        BUDGET_NATURE.NO_IDENTIFICADA,
        BUDGET_NATURE.INGRESO,
        BUDGET_NATURE.GASTO,
        BUDGET_NATURE.COSTO_DIRECTO
      ].includes(natureId);

      if (esDocumentoValido || esNaturalezaValida) {
        const formatted = this.formatMovementSummary(mov);

        if (transactionTypeId === TRANSACTION_TYPE.ENTRY) {
          ingresosMap.set(mov.id, formatted);
        } else if (transactionTypeId === TRANSACTION_TYPE.EXIT) {
          gastosMap.set(mov.id, formatted);
        }
      }
    }

    return {
      detalleIngresos: Array.from(ingresosMap.values()),
      detalleGastos: Array.from(gastosMap.values()),
    };
  }

  async findAllByProject(projectId: string): Promise<any[]> {
    const results = await this.prisma.zentraMovement.findMany({
      where: {
        deletedAt: null,
        budgetItem: {
          definition: {
            projectId: projectId,
          },
        }
      },
      include: this.includeRelations,
    });
    return results.map(this.formatMovement);
  }

  async findAllByCompany(companyId: string): Promise<any[]> {
    const results = await this.prisma.zentraMovement.findMany({
      where: {
        deletedAt: null,
        budgetItem: {
          definition: {
            project: {
              companyId: companyId,
            }
          },
        }
      },
      include: this.includeRelations,
    });
    return results.map(this.formatMovement);
  }

  async findAllByBankStatement(bankAccountId: string): Promise<any[]> {

    const movements = await this.prisma.zentraMovement.findMany({
      where: {
        deletedAt: null,
        bankAccountId
      },
      include: {
        transactionType: true,
        bankAccount: {
          include: {
            bank: true,
            currency: true,
          },
        }
      }
    });

    if (!movements.length) return [];

    const accountsMap: Record<string, any> = {};

    let minDate = moment(movements[0].paymentDate);
    let maxDate = moment(movements[0].paymentDate);

    // Procesar movimientos
    for (const m of movements) {
      const accountKey = `${m.bankAccount.bank.name}-${m.bankAccount.currency.name}`;

      if (!accountsMap[accountKey]) {
        accountsMap[accountKey] = {
          bankAccountId: m.bankAccountId,
          months: {}
        };
      }

      const months = accountsMap[accountKey].months;

      const date = moment(m.paymentDate);

      if (date.isBefore(minDate)) minDate = date.clone();
      if (date.isAfter(maxDate)) maxDate = date.clone();

      const monthKey = date.format("YYYY-MM");

      if (!months[monthKey]) months[monthKey] = 0;

      const amount = Number(m.amount);

      if (m.transactionTypeId === TRANSACTION_TYPE.ENTRY) {
        months[monthKey] += amount;
      } else if (m.transactionTypeId === TRANSACTION_TYPE.EXIT) {
        months[monthKey] -= amount;
      }
    }

    // Construir meses completos
    const allMonths: string[] = [];
    const cursor = minDate.clone().startOf("month");
    const end = maxDate.clone().endOf("month");

    while (cursor.isSameOrBefore(end)) {
      allMonths.push(cursor.format("YYYY-MM"));
      cursor.add(1, "month");
    }

    // Construir respuesta final
    const result: any[] = [];

    for (const accountKey of Object.keys(accountsMap)) {
      const { bankAccountId, months } = accountsMap[accountKey];

      let cumulative = 0;

      for (const month of allMonths) {
        const movementAmount = months[month] || 0;
        cumulative += movementAmount;

        const lastDay = moment(month + "-01").endOf("month").format("DD/MM/YYYY");

        result.push({
          date: lastDay,
          account: accountKey,
          bankAccountId, // 👈 AGREGADO AQUÍ
          amount: Number(cumulative.toFixed(2)),
        });
      }
    }

    // Orden final
    result.sort((a, b) => {
      const da = moment(a.date, "DD/MM/YYYY").toDate().getTime();
      const db = moment(b.date, "DD/MM/YYYY").toDate().getTime();
      if (da !== db) return db - da; // Descendente
      return a.account.localeCompare(b.account);
    });

    return result;
  }


  // Utilidad para dividir en lotes
  chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }



  async recalculateBudgetItems(companyId: string, preview: boolean) {
    const budgetItems = await this.prisma.zentraBudgetItem.findMany({
      where: { definition: { project: { companyId } } },
      select: { id: true, currencyId: true },
    });

    const movements = await this.prisma.zentraMovement.findMany({
      where: {
        deletedAt: null,
        budgetItem: { definition: { project: { companyId } } },
      },
      include: {
        exchangeRate: true,
        bankAccount: { select: { currencyId: true } }
      },
    });

    if (preview) return { preview: true, totalPartidas: budgetItems.length, totalMovimientos: movements.length };

    // --- PASO 3: RECALCULAR MOVIMIENTOS CON LÓGICA DE TRANSACCIÓN ---
    const updatedMovements = movements.map((m) => {
      const rawAmount = Number(m.amount);
      const rate = m.exchangeRate ? Number(m.exchangeRate.buyRate) : 1;

      // REPLICAR LÓGICA FRONTAL: Signo según Entrada/Salida
      // Asumiendo que m.transactionTypeId es el campo en tu modelo
      const isEntrada = m.transactionTypeId === TRANSACTION_TYPE.ENTRY;
      const sign = isEntrada ? 1 : -1;
      const adjustedAmount = rawAmount * sign;

      let soles = 0;
      let dolares = 0;

      if (m.bankAccount.currencyId === CURRENCY.DOLARES) {
        dolares = adjustedAmount;
        soles = adjustedAmount * rate;
      } else {
        soles = adjustedAmount;
        dolares = rate !== 0 ? adjustedAmount / rate : 0;
      }

      // REDONDEO A 2 DECIMALES (Igual que el frontal para evitar descalces)
      return {
        ...m,
        calculatedSoles: Number(soles.toFixed(2)),
        calculatedDolares: Number(dolares.toFixed(2)),
      };
    });

    // --- PASO 4: ACTUALIZAR MOVIMIENTOS ---
    const movementChunks = this.chunkArray(updatedMovements, 100);
    for (const chunk of movementChunks) {
      await Promise.all(
        chunk.map((m) =>
          this.prisma.zentraMovement.update({
            where: { id: m.id },
            data: {
              executedSoles: m.calculatedSoles,
              executedDolares: m.calculatedDolares,
              // Aquí guardamos el monto con signo si es necesario, 
              // o mantenemos el original según tu regla de negocio
              executedAmount: m.calculatedSoles // o la moneda que corresponda
            },
          })
        )
      );
    }

    // --- PASO 5: AGRUPAR Y RECALCULAR PARTIDAS ---
    const updatesPartidas: any[] = [];

    for (const item of budgetItems) {
      const list = updatedMovements.filter(m => m.budgetItemId === item.id);

      // Sumamos los valores ya redondeados (Paso crucial para que coincida con el frontal)
      const totalSoles = list.reduce((s, m) => s + m.calculatedSoles, 0);
      const totalDolares = list.reduce((s, m) => s + m.calculatedDolares, 0);

      const totalBase = item.currencyId === CURRENCY.SOLES ? totalSoles : totalDolares;

      updatesPartidas.push({
        id: item.id,
        executedAmount: Number(totalBase.toFixed(2)),
        executedSoles: Number(totalSoles.toFixed(2)),
        executedDolares: Number(totalDolares.toFixed(2)),
      });
    }

    // --- PASO 6: ACTUALIZAR PARTIDAS ---
    const itemChunks = this.chunkArray(updatesPartidas, 100);
    for (const chunk of itemChunks) {
      await Promise.all(
        chunk.map((u) =>
          this.prisma.zentraBudgetItem.update({
            where: { id: u.id },
            data: {
              executedAmount: u.executedAmount,
              executedSoles: u.executedSoles,
              executedDolares: u.executedDolares,
            },
          })
        )
      );
    }

    return { preview: false, totalPartidas: budgetItems.length, totalMovimientos: movements.length };
  }

  async recalculateBankAccount(companyId: string, preview: boolean) {
    // 1. Traer cuentas bancarias
    const bankAccounts = await this.prisma.zentraBankAccount.findMany({
      where: { project: { companyId } },
      select: { id: true },
    });

    // 2. Traer movimientos
    const movements = await this.prisma.zentraMovement.findMany({
      where: {
        deletedAt: null,
        budgetItem: {
          definition: { project: { companyId } },
        },
      },
      select: {
        transactionTypeId: true,
        amount: true,
        bankAccountId: true,
      },
    });

    // Solo preview
    if (preview) {
      return {
        preview: true,
        totalBankAccount: bankAccounts.length,
        totalMovimientos: movements.length,
      };
    }

    // 3. Agrupar por bank Account
    const grouped = movements.reduce((acc, m) => {
      if (!acc[m.bankAccountId]) acc[m.bankAccountId] = [];
      acc[m.bankAccountId].push(m);
      return acc;
    }, {} as Record<string, typeof movements>);

    const updates: any[] = [];

    // 4. Construir updates
    for (const item of bankAccounts) {
      const list = grouped[item.id] || [];

      let amount: number = 0;

      for (let itemMov of list) {
        if (itemMov.transactionTypeId === TRANSACTION_TYPE.ENTRY) {
          amount = Number((amount + Number(itemMov.amount)).toFixed(2))
        }
        if (itemMov.transactionTypeId === TRANSACTION_TYPE.EXIT) {
          amount = Number((amount - Number(itemMov.amount)).toFixed(2))
        }
      }

      updates.push({
        id: item.id,
        amount,
      });
    }

    const chunks = this.chunkArray(updates, 100);

    for (const chunk of chunks) {
      await Promise.all(
        chunk.map((u) =>
          this.prisma.zentraBankAccount.update({
            where: { id: u.id },
            data: {
              amount: u.amount,
            },
          })
        )
      );
    }

    return {
      preview: false,
      message: "Bank Accounts recalculados correctamente",
      totalBankAccount: bankAccounts.length,
      totalMovimientos: movements.length,
    };


  }


  async updateMovementBudgetItem(movementId: string, newBudgetItemId: string) {
    // 1. Buscamos el movimiento usando el cliente directo de prisma
    const movement = await this.prisma.zentraMovement.findUnique({
      where: { id: movementId }
    });

    if (!movement || movement.budgetItemId === newBudgetItemId) return;

    // 2. Revertir impacto en partida antigua (usando this.prisma dentro de adjustBalances)
    await this.adjustBalances(
      this.prisma,
      movement.bankAccountId,
      movement.budgetItemId,
      -Number(movement.executedAmount),
      -Number(movement.executedSoles),
      -Number(movement.executedDolares)
    );

    // 3. Aplicar impacto en partida nueva
    await this.adjustBalances(
      this.prisma,
      movement.bankAccountId,
      newBudgetItemId,
      Number(movement.executedAmount),
      Number(movement.executedSoles),
      Number(movement.executedDolares)
    );

    // 4. Actualizar el registro del movimiento
    await this.prisma.zentraMovement.update({
      where: { id: movementId },
      data: { budgetItemId: newBudgetItemId }
    });
  }


  async findByBudgetItems(filters: {
    startDate?: string;
    endDate?: string;
    budgetItemIds: string[];
  }) {
    const { startDate, endDate, budgetItemIds } = filters;

    const where: any = {
      deletedAt: null,
      budgetItemId: {
        in: budgetItemIds
      }
    };

    // 1. Filtro de Fechas (se mantiene igual)
    if (startDate || endDate) {
      where.paymentDate = {};
      if (startDate) {
        where.paymentDate.gte = moment(startDate).startOf('day').toDate();
      }
      if (endDate) {
        where.paymentDate.lte = moment(endDate).endOf('day').toDate();
      }
    }
    const results = await this.prisma.zentraMovement.findMany({
      where,
      include: this.includeRelations,
      orderBy: {
        paymentDate: 'desc',
      },
    });

    return {
      movements: results.map(item => this.formatMovement(item))
    };
  }


  async recalculateExchangeRatesByRange(startDateStr: string, endDateStr: string) {

    const start = moment.utc(startDateStr, 'DD/MM/YYYY').startOf('day').toDate();
    const end = moment.utc(endDateStr, 'DD/MM/YYYY').endOf('day').toDate();

    const movements = await this.prisma.zentraMovement.findMany({
      where: {
        paymentDate: { gte: start, lte: end },
        deletedAt: null,
      },
      orderBy: { paymentDate: 'asc' }
    });

    const results: any = {
      processed: 0,
      errors: []
    };

    for (const mov of movements) {
      try {

        await this.update(mov.id, {
          amount: mov.amount,
          paymentDate: mov.paymentDate,
          bankAccountId: mov.bankAccountId,
          transactionTypeId: mov.transactionTypeId,
        } as any);

        results.processed++;
      } catch (error) {
        results.errors.push({ id: mov.id, error: error.message });
      }
    }

    return {
      message: 'Proceso de recalculo finalizado',
      ...results
    };
  }



  async getBudgetSummaryByYears(projectId: string, startDateParam: string, endDateParam: string) {
    // 1. Definir rango de fechas para la auditoría (2022 - 2024)
    const startDate = moment(startDateParam).startOf('day').toDate();
    const endDate = moment(endDateParam).endOf('day').toDate();

    // 2. Traer las partidas del proyecto (con su presupuesto 'amount')
    // Nota: Ajusta la relación según tu esquema de Prisma si es necesario
    const budgetItems = await this.prisma.zentraBudgetItem.findMany({
      where: {
        definition: {
          projectId: projectId,
          visibilityId: VISIBIILITY.VISIBLE, // Usando tu constante de visibilidad
        },
      },
      include: {
        definition: true,
      },
    });

    // 3. Traer los movimientos en el rango de fechas para el proyecto
    const movements = await this.prisma.zentraMovement.findMany({
      where: {
        deletedAt: null,
        paymentDate: {
          gte: startDate,
          lte: endDate,
        },
        budgetItem: {
          definition: {
            projectId: projectId,
          },
        },
      },
      include: {
        bankAccount: {
          include: {
            currency: true,
          },
        },
        transactionType: true,
        exchangeRate: true,
        budgetItem: {
          include: {
            definition: true,
          },
        },
      },
    });

    // 4. Inicializar el mapa del resumen usando las partidas encontradas
    const summaryMap: Record<string, {
      budgetItemName: string;
      budget: number;
      '2022': number;
      '2023': number;
      '2024': number;
      total: number;
    }> = {};

    budgetItems.forEach((item) => {
      summaryMap[item.id] = {
        budgetItemName: item.definition.name,
        budget: Number(item.amount) || 0, // El presupuesto de la partida en dólares
        '2022': 0,
        '2023': 0,
        '2024': 0,
        total: 0,
      };
    });

    // 5. Procesar y dolarizar cada movimiento (Réplica de la lógica Frontend)
    movements.forEach((mov) => {
      const budgetItemId = mov.budgetItem?.id;
      if (!budgetItemId || !summaryMap[budgetItemId]) return;

      const paymentYear = moment(mov.paymentDate).year();
      const yearKey = paymentYear.toString() as '2022' | '2023' | '2024';

      // Solo nos interesan los años de la auditoría
      if (yearKey !== '2022' && yearKey !== '2023' && yearKey !== '2024') return;

      const exchangeRate = Number(mov.exchangeRate?.buyRate || 1);
      const amount = Number(mov.amount);
      const isEntry = mov.transactionType.id === TRANSACTION_TYPE.ENTRY; // ID_MODELS.transactionTypeEntrada

      let totalDolares = 0;

      // Lógica idéntica al Frontend
      const adjustedAmount = isEntry ? amount : amount * -1;

      if (mov.bankAccount.currency.id === CURRENCY.SOLES) {
        totalDolares = adjustedAmount / exchangeRate;
      } else if (mov.bankAccount.currency.id === CURRENCY.DOLARES) {
        totalDolares = adjustedAmount;
      } else {
        // Por seguridad, si hay otra moneda o por defecto
        totalDolares = adjustedAmount;
      }

      // Redondear a 2 decimales tal cual lo hacía el front: Number(Number(...).toFixed(2))
      totalDolares = Number(totalDolares.toFixed(2));

      // Acumular en el año correspondiente y en el total general ejecutado
      summaryMap[budgetItemId][yearKey] += totalDolares;
      summaryMap[budgetItemId].total += totalDolares;
    });

    // 6. Dar formato final redondeando los acumulados
    const result = Object.entries(summaryMap)
      .map(([id, item]) => ({
        id: id,
        partida: item.budgetItemName,
        presupuesto: Number(item.budget.toFixed(2)),
        '2022': Math.abs(Number(item['2022'].toFixed(2))),
        '2023': Math.abs(Number(item['2023'].toFixed(2))),
        '2024': Math.abs(Number(item['2024'].toFixed(2))),
        totalEjecutado: Math.abs(Number(item.total.toFixed(2))),
      }))
      .sort((a, b) => a.partida.localeCompare(b.partida));

    return result;
  }

  async getBudgetSummaryByYears2(projectId: string, startDateParam: string, endDateParam: string) {
    // 1. Definir rango de fechas para la auditoría (2022 - 2024)
    const startDate = moment(startDateParam).startOf('day').toDate();
    const endDate = moment(endDateParam).endOf('day').toDate();

    // 2. Traer las partidas del proyecto (con su presupuesto 'amount')
    // Nota: Ajusta la relación según tu esquema de Prisma si es necesario
    const budgetItems = await this.prisma.zentraBudgetItem.findMany({
      where: {
        definition: {
          projectId: projectId,
          visibilityId: VISIBIILITY.VISIBLE, // Usando tu constante de visibilidad
        },
      },
      include: {
        definition: true,
      },
    });

    // 3. Traer los movimientos en el rango de fechas para el proyecto
    const movements = await this.prisma.zentraMovement.findMany({
      where: {
        deletedAt: null,
        paymentDate: {
          gte: startDate,
          lte: endDate,
        },
        budgetItem: {
          definition: {
            projectId: projectId,
          },
        },
      },
      include: {
        bankAccount: {
          include: {
            currency: true,
          },
        },
        transactionType: true,
        exchangeRate: true,
        budgetItem: {
          include: {
            definition: true,
          },
        },
      },
    });

    // 4. Inicializar el mapa del resumen usando las partidas encontradas
    const summaryMap: Record<string, {
      budgetItemName: string;
      budget: number;
      '2023': number;
      '2024': number;
      '2025': number;
      total: number;
    }> = {};

    budgetItems.forEach((item) => {
      summaryMap[item.id] = {
        budgetItemName: item.definition.name,
        budget: Number(item.amount) || 0, // El presupuesto de la partida en dólares
        '2023': 0,
        '2024': 0,
        '2025': 0,
        total: 0,
      };
    });

    // 5. Procesar y dolarizar cada movimiento (Réplica de la lógica Frontend)
    movements.forEach((mov) => {
      const budgetItemId = mov.budgetItem?.id;
      if (!budgetItemId || !summaryMap[budgetItemId]) return;

      const paymentYear = moment(mov.paymentDate).year();
      const yearKey = paymentYear.toString() as '2023' | '2024' | '2025';

      // Solo nos interesan los años de la auditoría
      if (yearKey !== '2023' && yearKey !== '2024' && yearKey !== '2025') return;

      const exchangeRate = Number(mov.exchangeRate?.buyRate || 1);
      const amount = Number(mov.amount);
      const isEntry = mov.transactionType.id === TRANSACTION_TYPE.ENTRY; // ID_MODELS.transactionTypeEntrada

      let totalDolares = 0;

      // Lógica idéntica al Frontend
      const adjustedAmount = isEntry ? amount : amount * -1;

      if (mov.bankAccount.currency.id === CURRENCY.SOLES) {
        totalDolares = adjustedAmount / exchangeRate;
      } else if (mov.bankAccount.currency.id === CURRENCY.DOLARES) {
        totalDolares = adjustedAmount;
      } else {
        // Por seguridad, si hay otra moneda o por defecto
        totalDolares = adjustedAmount;
      }

      // Redondear a 2 decimales tal cual lo hacía el front: Number(Number(...).toFixed(2))
      totalDolares = Number(totalDolares.toFixed(2));

      // Acumular en el año correspondiente y en el total general ejecutado
      summaryMap[budgetItemId][yearKey] += totalDolares;
      summaryMap[budgetItemId].total += totalDolares;
    });

    // 6. Dar formato final redondeando los acumulados
    const result = Object.entries(summaryMap)
      .map(([id, item]) => ({
        id: id,
        partida: item.budgetItemName,
        presupuesto: Number(item.budget.toFixed(2)),
        '2023': Math.abs(Number(item['2023'].toFixed(2))),
        '2024': Math.abs(Number(item['2024'].toFixed(2))),
        '2025': Math.abs(Number(item['2025'].toFixed(2))),
        totalEjecutado: Math.abs(Number(item.total.toFixed(2))),
      }))
      .sort((a, b) => a.partida.localeCompare(b.partida));

    return result;
  }




}