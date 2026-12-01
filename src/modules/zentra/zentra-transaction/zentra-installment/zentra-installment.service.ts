import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { CreateZentraInstallmentDto } from './dto/create-zentra-installment.dto';
import { UpdateZentraInstallmentDto } from './dto/update-zentra-installment.dto';
import * as moment from 'moment';

import { ZentraMovementService } from '../../zentra-transaction/zentra-movement/zentra-movement.service';
import { ZentraDocumentService } from '../../zentra-transaction/zentra-document/zentra-document.service';

import { INSTALLMENT_STATUS, DOCUMENT_STATUS, CURRENCY, TRANSACTION_TYPE, MOVEMENT_CATEGORY, MOVEMENT_STATUS } from 'src/shared/constants/app.constants';

@Injectable()
export class ZentraInstallmentService {

  constructor(
    private prisma: PrismaService,
    private zentraMovementService: ZentraMovementService,
    @Inject(forwardRef(() => ZentraDocumentService))
    private readonly zentraDocumentService: ZentraDocumentService,
  ) { }

  async create(createZentraInstallmentDto: CreateZentraInstallmentDto) {
    return this.prisma.zentraInstallment.create({
      data: createZentraInstallmentDto,
    });
  }

  async findAll() {
    const installments = await this.prisma.zentraInstallment.findMany({
      where: {
        deletedAt: null,
      },
      orderBy: { letra: 'asc' },
      include: {
        installmentStatus: {
          select: { id: true, name: true },
        },
        currency: {
          select: { id: true, name: true },
        },
        scheduledIncomeDocument: {
          select: {
            id: true,
            documentId: true, // 👈 aquí obtienes el documentId
          },
        },
        documentType: {               // 👈 AÑADIR
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return installments.map(i => ({
      id: i.id,
      letra: i.letra,
      capital: i.capital,
      interest: i.interest,
      totalAmount: i.totalAmount,
      extra: i.extra,
      dueDate: moment(i.dueDate).format('DD/MM/YYYY'),

      installmentStatusId: i.installmentStatus.id,
      installmentStatusName: i.installmentStatus.name,
      scheduledIncomeDocumentId: i.scheduledIncomeDocumentId,
      documentId: i.scheduledIncomeDocument?.documentId ?? null,

      paidAmount: i.paidAmount,

      currencyId: i.currency.id,
      currencyName: i.currency.name,
      idFirebase: !i.idFirebase ? '' : i.idFirebase,

      code: i.code ?? '',
      description: i.description,
      documentDate: i.documentDate
        ? moment(i.documentDate).format('DD/MM/YYYY')
        : null,
      documentTypeId: i.documentType?.id ?? null,
      documentTypeName: i.documentType?.name ?? null,

    }));
  }

  async findOne(id: string) {
    return this.prisma.zentraInstallment.findUnique({
      where: { id },
      include: {
        installmentStatus: true,
        scheduledIncomeDocument: true,
        scheduledDebtDocument: true,
        currency: true
      },
    });
  }

  async update(id: string, updateZentraInstallmentDto: UpdateZentraInstallmentDto) {
    return this.prisma.zentraInstallment.update({
      where: { id },
      data: updateZentraInstallmentDto,
    });
  }

  async updateSimple(id: string, updateZentraInstallmentDto: any) {
    return this.prisma.zentraInstallment.update({
      where: { id },
      data: updateZentraInstallmentDto,
    });
  }



  async remove(id: string) {

    // Primero debes de remover todos los movimientos asignados a esta cuota
    const listMovementInstallment =
      await this.zentraMovementService.findByInstallment(id);

    for (let item of listMovementInstallment) {
      await this.zentraMovementService.remove(item.id)
    }

    await this.recalculateInstallmentAndDocument(id);

    return this.prisma.zentraInstallment.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async restore(id: string) {
    return this.prisma.zentraInstallment.update({
      where: { id },
      data: { deletedAt: null },
    });
  }

  async findAllByScheduled(scheduledIncomeDocumentId: string) {
    const installments = await this.prisma.zentraInstallment.findMany({
      where: {
        scheduledIncomeDocumentId,
        deletedAt: null,
      },
      orderBy: { letra: 'asc' },
      include: {
        installmentStatus: {
          select: { id: true, name: true },
        },
        currency: {
          select: { id: true, name: true },
        },
        scheduledIncomeDocument: {
          select: {
            id: true,
            documentId: true, // 👈 aquí obtienes el documentId
          },
        },
        documentType: {               // 👈 AÑADIR
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return installments.map(i => ({
      id: i.id,
      letra: i.letra,
      capital: i.capital,
      interest: i.interest,
      totalAmount: i.totalAmount,
      extra: i.extra,
      dueDate: moment(i.dueDate).format('DD/MM/YYYY'),
      installmentStatusId: i.installmentStatus.id,
      installmentStatusName: i.installmentStatus.name,
      scheduledIncomeDocumentId: i.scheduledIncomeDocumentId,
      paidAmount: i.paidAmount,
      description: i.description,
      code: i.code ?? '',

      currencyId: i.currency.id,
      currencyName: i.currency.name,
      documentId: i.scheduledIncomeDocument?.documentId ?? null,


      documentDate: i.documentDate
        ? moment(i.documentDate).format('DD/MM/YYYY')
        : null,
      documentTypeId: i.documentType?.id ?? null,
      documentTypeName: i.documentType?.name ?? null,

    }));


  }

  async findAllByScheduledDebt(scheduledDebtDocumentId: string) {
    const installments = await this.prisma.zentraInstallment.findMany({
      where: {
        scheduledDebtDocumentId,
        deletedAt: null,
      },
      orderBy: { letra: 'asc' },
      include: {
        installmentStatus: {
          select: { id: true, name: true },
        },
        currency: {
          select: { id: true, name: true },
        },
        scheduledDebtDocument: {
          select: {
            id: true,
            documentId: true, // 👈 aquí obtienes el documentId
          },
        },
        documentType: {               // 👈 AÑADIR
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return installments.map(i => ({
      id: i.id,
      letra: i.letra,
      capital: i.capital,
      interest: i.interest,
      totalAmount: i.totalAmount,
      extra: i.extra,
      dueDate: moment(i.dueDate).format('DD/MM/YYYY'),
      installmentStatusId: i.installmentStatus.id,
      installmentStatusName: i.installmentStatus.name,
      scheduledDebtDocumentId: i.scheduledDebtDocumentId,
      paidAmount: i.paidAmount,
      description: i.description,
      code: i.code ?? '',

      currencyId: i.currency.id,
      currencyName: i.currency.name,
      documentId: i.scheduledDebtDocument?.documentId ?? null,

      documentDate: i.documentDate
        ? moment(i.documentDate).format('DD/MM/YYYY')
        : null,
      documentTypeId: i.documentType?.id ?? null,
      documentTypeName: i.documentType?.name ?? null,

    }));


  }

  async addMovement(data: any) { 
    const movementData = await this.createMovement({
      code: data.code,
      description: data.description,
      documentId: data.documentId,
      amount: data.amount,
      transactionTypeId: data.transactionTypeId,
      movementCategoryId: data.movementCategoryId,
      budgetItemId: data.budgetItemId,
      bankAccountId: data.bankAccountId,
      movementStatusId: data.movementStatusId,
      date: data.paymentDate,
      installmentId: data.installmentId,
      idFirebase: !data.idFirebase ? '' : data.idFirebase,
    });

    this.recalculateInstallmentAndDocument(data.installmentId);

    return movementData
  }


  async addPayment(data: any) {


    if (data.capital > 0) {
      await this.createMovement({

        date: data.paymentDate,
        installmentId: data.installmentId,
        idFirebase: '',
        amount: data.capital,
        code: 'Capital cuota ' + data.letra,
        description: 'Capital cuota ' + data.letra,
        bankAccountId: data.bankAccountId,
        documentId: data.documentId,

        budgetItemId: data.budgetItemId1,
        movementCategoryId: data.movementCategoryId1,

        transactionTypeId: TRANSACTION_TYPE.EXIT,
        movementStatusId: MOVEMENT_STATUS.CATEGORIZADO,
      });
    }

    let debtAmount = Number(data.extra + data.interest)
    if (debtAmount > 0) {
      await this.createMovement({

        date: data.paymentDate,
        installmentId: data.installmentId,
        idFirebase: '',
        amount: debtAmount,
        code: 'Interés cuota ' + data.letra,
        description: 'Interés cuota ' + data.letra,
        bankAccountId: data.bankAccountId,
        documentId: data.documentId,

        budgetItemId: data.budgetItemId2,
        movementCategoryId: data.movementCategoryId2,

        transactionTypeId: TRANSACTION_TYPE.EXIT,
        movementStatusId: MOVEMENT_STATUS.CATEGORIZADO,
      });
    }

    return this.recalculateInstallmentAndDocument(data.installmentId);
  }

  async removeMovement(id: string) {
    const movementData = await this.zentraMovementService.findOne(id);
    const installmentData = movementData?.installment;

    await this.zentraMovementService.remove(id);

    if (!installmentData || !installmentData.id) {
      return;
    }

    return this.recalculateInstallmentAndDocument(installmentData.id);
  }

  async updateMovement(id: string, data: any) {
    await this.zentraMovementService.update(id, data);
    return this.recalculateInstallmentAndDocument(data.installmentId);
  }

  async recalculateSimpleInstallmentAndDocument(installmentId: string) {
    return this.recalculateInstallmentAndDocument(installmentId);
  }


  private async recalculateInstallmentAndDocument(installmentId: string) {
    const installmentData = await this.findOne(installmentId);

    // 🔹 Determinar si la cuota pertenece a un documento de ingreso o de deuda
    const isIncome = !!installmentData?.scheduledIncomeDocument;
    const isDebt = !!installmentData?.scheduledDebtDocument;

    if (!isIncome && !isDebt) {
      throw new Error('El installment no tiene documento asociado (ni ingreso ni deuda).');
    }

    // 🔹 Obtener el documento correspondiente
    const documentId = isIncome
      ? installmentData?.scheduledIncomeDocument?.documentId
      : installmentData?.scheduledDebtDocument?.documentId;

    const documentData = await this.zentraDocumentService.findOne(documentId + '');

    // 🔹 Movimientos asociados
    const listMovementInstallment =
      await this.zentraMovementService.findByInstallmentSimple(installmentId);

    const listMovementDocument =
      await this.zentraMovementService.findByDocumentSimple(documentData?.id);

    // 🔹 Variables iniciales
    let paidAmountInstallment = 0;
    let paidAmountDocument = 0;
    let installmentStatusId = INSTALLMENT_STATUS.PENDIENTE;
    let documentStatusId = DOCUMENT_STATUS.PENDIENTE;

    // 🔹 Calcular monto pagado de la cuota
    for (const item of listMovementInstallment) {
      paidAmountInstallment += Number(
        installmentData?.currency.id === CURRENCY.SOLES
          ? Math.abs(Number(item.executedSoles))
          : Math.abs(Number(item.executedDolares)),
      );
    }

    // 🔹 Calcular monto pagado del documento
    for (const item of listMovementDocument) {
      paidAmountDocument += Number(
        documentData?.currencyId === CURRENCY.SOLES
          ? Math.abs(Number(item.executedSoles))
          : Math.abs(Number(item.executedDolares)),
      );
    }

    // 🔹 Evaluar estado de la cuota
    if (paidAmountInstallment >= Number(installmentData?.totalAmount)) {
      installmentStatusId = INSTALLMENT_STATUS.PAGADO;
    } else if (
      paidAmountInstallment < Number(installmentData?.totalAmount) &&
      paidAmountInstallment > 0
    ) {
      installmentStatusId = INSTALLMENT_STATUS.PARCIAL;
    }

    // 🔹 Evaluar estado del documento
    if (paidAmountDocument >= Number(documentData?.amountToPay)) {
      documentStatusId = DOCUMENT_STATUS.PAGADO;
    } else if (
      paidAmountDocument < Number(documentData?.amountToPay) &&
      paidAmountDocument > 0
    ) {
      documentStatusId = DOCUMENT_STATUS.PENDIENTE;
    }

    // 🔹 Actualizar documento
    await this.zentraDocumentService.updateStatusAndPaidAmount(documentData?.id, {
      paidAmount: paidAmountDocument,
      documentStatusId,
    });

    // 🔹 Actualizar cuota
    return this.prisma.zentraInstallment.update({
      where: { id: installmentId },
      data: {
        paidAmount: paidAmountInstallment,
        installmentStatusId,
      },
    });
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
    installmentId: string;
    date: string;
    idFirebase: string;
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
      installmentId: data.installmentId,
      autorizeDate: data.date,
      generateDate: data.date,
      paymentDate: data.date,
      idFirebase: !data.idFirebase ? '' : data.idFirebase
    });
  }



  async findDebtsYear(projectId: string, year: number) {
    const targetYear = year ?? moment().year();

    const startOfYear = moment().year(targetYear).startOf('year').toDate();
    const endOfYear = moment().year(targetYear).endOf('year').toDate();

    const installments = await this.prisma.zentraInstallment.findMany({
      where: {
        deletedAt: null,
        dueDate: {
          gte: startOfYear,
          lte: endOfYear,
        },
        installmentStatusId: {
          not: INSTALLMENT_STATUS.PAGADO, // Solo pendientes o parciales
        },
        scheduledIncomeDocument: {
          document: {
            budgetItem: {
              definition: {
                projectId: projectId, // 👈 filtro por proyecto
              },
            },
          },
        },
      },
      include: {
        currency: { select: { id: true, name: true } },
        scheduledIncomeDocument: {
          include: {
            lot: {
              select: { id: true, name: true }, // Lote
            },
            document: {
              include: {
                party: {
                  select: { id: true, name: true, document: true }, // Proveedor
                },
              },
            },
          },
        },
      },
      orderBy: [
        {
          scheduledIncomeDocument: {
            lot: {
              name: 'asc',
            },
          },
        },
        {
          letra: 'asc',
        },
      ],
    });

    // 🔹 Aquí necesitas tu servicio/tipo de cambio (ejemplo simple con fijo 3.8)
    const exchangeRate = await this.getExchangeRateByDate(new Date());

    return installments.map(i => {
      let totalAmount = Number(i.totalAmount);
      let paidAmount = Number(i.paidAmount);

      let amountUSD = Number((totalAmount - paidAmount));
      let amountPending = Number((totalAmount - paidAmount));

      // Si la cuota está en SOLES → convertir a dólares
      if (i.currencyId === CURRENCY.SOLES && exchangeRate) {
        amountUSD = amountUSD / Number(exchangeRate.buyRate);
      }

      return {
        installmentId: i.id,
        dueDate: moment(i.dueDate).format('DD/MM/YYYY'),
        status: i.installmentStatusId,
        amountUSD: Number(amountUSD.toFixed(2)),
        amountPending: Number(amountPending.toFixed(2)),

        exchangeRate: Number(exchangeRate?.buyRate),
        currencyId: i.currency.id,
        currencyName: i.currency.name,

        letra: i.letra,
        totalAmount: i.totalAmount,
        paidAmount: i.paidAmount,

        lot: i.scheduledIncomeDocument?.lot?.name ?? null,
        provider: i.scheduledIncomeDocument?.document?.party?.name ?? null,
        document: i.scheduledIncomeDocument?.document?.party?.document ?? null,
      };
    });
  }


  async findDebtsAll(projectId: string) {
    const installments = await this.prisma.zentraInstallment.findMany({

      where: {
        deletedAt: null,
        installmentStatusId: {
          not: INSTALLMENT_STATUS.PAGADO, // Solo pendientes o parciales
        },
        scheduledIncomeDocument: {
          document: {
            budgetItem: {
              definition: {
                projectId: projectId, // 👈 filtro por proyecto
              },
            },
          },
        },
      },

      include: {
        currency: { select: { id: true, name: true } },
      },
      orderBy: [
        {
          scheduledIncomeDocument: {
            lot: {
              name: 'asc',
            },
          },
        },
        {
          letra: 'asc',
        },
      ],
    });

    const exchangeRate = await this.getExchangeRateByDate(new Date());

    let totalDebtUSD = 0;

    for (const i of installments) {
      let totalAmount = Number(i.totalAmount);
      let paidAmount = Number(i.paidAmount);

      let amountUSD = Math.abs(totalAmount - paidAmount);

      if (i.currencyId === CURRENCY.SOLES && exchangeRate) {
        amountUSD = amountUSD / Number(exchangeRate.buyRate);
      }

      totalDebtUSD += amountUSD;
    }

    return Number(totalDebtUSD.toFixed(2));
  }

  async getExchangeRateByDate(date: Date) {
    const normalizedDate = moment(date).startOf('day').toDate();

    let exchangeRate = await this.prisma.zentraExchangeRate.findFirst({
      where: {
        date: {
          lte: normalizedDate,
        },
      },
      orderBy: { date: 'desc' },
    });

    return exchangeRate;
  }



  async findAllByProject(projectId: string) {
    const installments = await this.prisma.zentraInstallment.findMany({
      where: {
        deletedAt: null,
        scheduledIncomeDocument: {
          document: {
            budgetItem: {
              definition: {
                projectId: projectId, // 👈 filtro por proyecto
              },
            },
          },
        },
      },
      orderBy: { letra: 'asc' },
      include: {
        installmentStatus: {
          select: { id: true, name: true },
        },
        currency: {
          select: { id: true, name: true },
        },
        scheduledIncomeDocument: {
          select: {
            id: true,
            documentId: true, // 👈 aquí obtienes el documentId
          },
        },
        documentType: {               // 👈 AÑADIR
          select: {
            id: true,
            name: true,
          },
        },

      },
    });

    return installments.map(i => ({
      id: i.id,
      letra: i.letra,
      capital: i.capital,
      interest: i.interest,
      totalAmount: i.totalAmount,
      extra: i.extra,
      dueDate: moment(i.dueDate).format('DD/MM/YYYY'),

      installmentStatusId: i.installmentStatus.id,
      installmentStatusName: i.installmentStatus.name,
      scheduledIncomeDocumentId: i.scheduledIncomeDocumentId,
      documentId: i.scheduledIncomeDocument?.documentId ?? null,

      paidAmount: i.paidAmount,
      description: i.description,
      code: i.code ?? '',

      currencyId: i.currency.id,
      currencyName: i.currency.name,
      idFirebase: !i.idFirebase ? '' : i.idFirebase,


      documentDate: i.documentDate
        ? moment(i.documentDate).format('DD/MM/YYYY')
        : null,
      documentTypeId: i.documentType?.id ?? null,
      documentTypeName: i.documentType?.name ?? null,

    }));
  }

  async findAllByCompany(companyId: string) {
    const installments = await this.prisma.zentraInstallment.findMany({
      where: {
        deletedAt: null,
        scheduledIncomeDocument: {
          document: {
            budgetItem: {
              definition: {
                project: {
                  companyId
                }
              },
            },
          },
        },
      },
      orderBy: { letra: 'asc' },
      include: {
        installmentStatus: {
          select: { id: true, name: true },
        },
        currency: {
          select: { id: true, name: true },
        },
        scheduledIncomeDocument: {
          select: {
            id: true,
            documentId: true,
            document: {
              include: {
                budgetItem: {
                  select: {
                    id: true
                  }
                }
              }
            }
          },
        },
        documentType: {               // 👈 AÑADIR
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return installments.map(i => ({
      id: i.id,
      letra: i.letra,
      capital: i.capital,
      interest: i.interest,
      totalAmount: i.totalAmount,
      extra: i.extra,
      dueDate: moment(i.dueDate).format('DD/MM/YYYY'),

      installmentStatusId: i.installmentStatus.id,
      installmentStatusName: i.installmentStatus.name,
      scheduledIncomeDocumentId: i.scheduledIncomeDocumentId,
      documentId: i.scheduledIncomeDocument?.documentId ?? null,

      paidAmount: i.paidAmount,
      description: i.description,
      code: i.code ?? '',

      currencyId: i.currency.id,
      currencyName: i.currency.name,

      budgetItemId: i.scheduledIncomeDocument?.document.budgetItem.id,

      idFirebase: !i.idFirebase ? '' : i.idFirebase,

      documentDate: i.documentDate
        ? moment(i.documentDate).format('DD/MM/YYYY')
        : null,
      documentTypeId: i.documentType?.id ?? null,
      documentTypeName: i.documentType?.name ?? null,

    }));
  }

  async findAllByCompanyDebt(companyId: string) {
    const installments = await this.prisma.zentraInstallment.findMany({
      where: {
        deletedAt: null,
        scheduledDebtDocument: {
          document: {
            budgetItem: {
              definition: {
                project: {
                  companyId
                }
              },
            },
          },
        },
      },
      orderBy: { letra: 'asc' },
      include: {
        installmentStatus: {
          select: { id: true, name: true },
        },
        currency: {
          select: { id: true, name: true },
        },
        scheduledDebtDocument: {
          select: {
            id: true,
            documentId: true,
            document: {
              include: {
                budgetItem: {
                  select: {
                    id: true
                  }
                }
              }
            }
          },
        },
        documentType: {               // 👈 AÑADIR
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return installments.map(i => ({
      id: i.id,
      letra: i.letra,
      capital: i.capital,
      interest: i.interest,
      totalAmount: i.totalAmount,
      extra: i.extra,
      dueDate: moment(i.dueDate).format('DD/MM/YYYY'),

      installmentStatusId: i.installmentStatus.id,
      installmentStatusName: i.installmentStatus.name,
      scheduledDebtDocumentId: i.scheduledDebtDocumentId,
      documentId: i.scheduledDebtDocument?.documentId ?? null,

      paidAmount: i.paidAmount,
      description: i.description,
      code: i.code ?? '',

      currencyId: i.currency.id,
      currencyName: i.currency.name,

      budgetItemId: i.scheduledDebtDocument?.document.budgetItem.id,

      idFirebase: !i.idFirebase ? '' : i.idFirebase,

      documentDate: i.documentDate
        ? moment(i.documentDate).format('DD/MM/YYYY')
        : null,
      documentTypeId: i.documentType?.id ?? null,
      documentTypeName: i.documentType?.name ?? null,

    }));
  }


  async getReportMovementsByScheduled(scheduledIncomeDocumentId: string) {
    const installments = await this.prisma.zentraInstallment.findMany({
      where: {
        scheduledIncomeDocumentId,
        deletedAt: null,
      },
      orderBy: { letra: 'asc' },
      include: {
        movements: {
          where: { deletedAt: null },
          include: {
            bankAccount: {
              include: {
                currency: true,
                bank: true,
              }
            },
            exchangeRate: true
          }
        },
        currency: { select: { name: true } }
      },
    });

    return installments.map(inst => ({
      installmentNumber: inst.letra,
      dueDate: moment(inst.dueDate).format('DD/MM/YYYY'),
      totalAmount: inst.totalAmount,
      paidAmount: inst.paidAmount,
      currency: inst.currency.name,

      movements: inst.movements.map(mov => ({
        paymentDate: moment(mov.paymentDate).format('DD/MM/YYYY'),
        amount: mov.amount,
        description: mov.description,
        bankName: mov.bankAccount.bank.name,
        currencyName: mov.bankAccount.currency.name,
        code: mov.code,
        exchangeRate: mov.exchangeRate?.sellRate
      }))
    }));
  }




}