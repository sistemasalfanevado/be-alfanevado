import { Body, Controller, Post } from '@nestjs/common';
import {
    ZentraGlobalViewService,
    GlobalPortfoliosProjectsFilter,
    GlobalInstallmentsDetailFilter,
} from './zentra-global-view.service';

@Controller('zentra-global-view')
export class ZentraGlobalViewController {
    constructor(private readonly globalViewService: ZentraGlobalViewService) { }

    @Post('portfolios-projects')
    getPortfoliosAndProjects(@Body() filters: GlobalPortfoliosProjectsFilter) {
        return this.globalViewService.getPortfoliosAndProjectsSummary(filters);
    }

    @Post('installments-detail')
    getInstallmentsDetail(@Body() filters: GlobalInstallmentsDetailFilter) {
        return this.globalViewService.getInstallmentsDetail(filters);
    }

    @Post('monthly-collection-evolution')
    getMonthlyCollectionEvolution(@Body() filters: GlobalPortfoliosProjectsFilter) {
        return this.globalViewService.getMonthlyCollectionEvolution(filters);
    }

    @Post('monthly-unpaid-evolution')
    getMonthlyUnpaidEvolution(@Body() filters: GlobalPortfoliosProjectsFilter) {
        return this.globalViewService.getMonthlyUnpaidEvolution(filters);
    }
}