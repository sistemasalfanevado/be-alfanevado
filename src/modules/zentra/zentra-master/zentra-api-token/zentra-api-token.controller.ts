import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Headers,
  UseGuards,
} from '@nestjs/common';
import { ZentraApiTokenService } from './zentra-api-token.service';
import { CreateApiTokenDto } from './dto/create-api-token.dto';

@Controller('zentra-api-tokens')
export class ZentraApiTokenController {
  constructor(
    private readonly zentraApiTokenService: ZentraApiTokenService,
  ) {}

  /**
   * POST /zentra-api-tokens
   * Crea un nuevo token de API.
   * Body: { "name": "Proveedor XYZ", "expirationMinutes": 1440 }
   * Response: { id, token (plano), name, expirationMinutes, expiresAt, ... }
   */
  @Post()
  create(@Body() createDto: CreateApiTokenDto) {
    return this.zentraApiTokenService.create(createDto);
  }

  /**
   * GET /zentra-api-tokens
   * Lista todos los tokens existentes (solo metadatos, NUNCA el token real).
   * Response: [ { id, name, expirationMinutes, expiresAt, revoked, createdAt }, ... ]
   */
  @Get()
  findAll() {
    return this.zentraApiTokenService.findAll();
  }

  /**
   * DELETE /zentra-api-tokens/:id
   * Revoca/elimina un token.
   * Response: { id, message: "Token revocado correctamente" }
   */
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.zentraApiTokenService.remove(id);
  }
}
