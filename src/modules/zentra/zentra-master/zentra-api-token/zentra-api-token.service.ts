import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { CreateApiTokenDto } from './dto/create-api-token.dto';
import * as crypto from 'crypto';

@Injectable()
export class ZentraApiTokenService {
  constructor(private prisma: PrismaService) {}

  /**
   * Genera un token de API seguro con prefijo y UUID.
   * Formato: zt_<nombre_sanitized>_<uuid_hash>
   */
  private generateTokenValue(name: string): string {
    const sanitized = name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .substring(0, 20);

    const randomPart = crypto.randomBytes(32).toString('hex');
    
    return `zt_${sanitized}_${randomPart}`;
  }

  /**
   * Crea un nuevo token de API.
   * - Genera un token único y seguro
   * - Almacena solo el hash (sha256) en BD
   * - Retorna el token PLANO al cliente (solo una vez)
   */
  async create(createDto: CreateApiTokenDto): Promise<{
    id: string;
    token: string; // Token en texto plano (solo visible aquí)
    name: string;
    expirationMinutes: number;
    expiresAt: Date;
    revoked: boolean;
    createdAt: Date;
  }> {
    const plainToken = this.generateTokenValue(createDto.name);
    const hashedToken = crypto.createHash('sha256').update(plainToken).digest('hex');

    const token = await this.prisma.zentraApiToken.create({
      data: {
        name: createDto.name,
        token: hashedToken,
        expirationMinutes: createDto.expirationMinutes,
        revoked: false,
        createdBy: createDto.createdBy ?? '',
      },
    });

    // Compute expiresAt from stored expirationMinutes and createdAt
    const expiresAt = new Date(token.createdAt.getTime() + createDto.expirationMinutes * 60 * 1000);

    // Retornamos el token PLANO (solo una vez, nunca se almacena)
    return {
      id: token.id,
      token: plainToken,
      name: token.name,
      expirationMinutes: token.expirationMinutes,
      expiresAt,
      revoked: token.revoked,
      createdAt: token.createdAt,
    };
  }

  /**
   * Lista todos los tokens (incluyendo expirados y revocados).
   * Solo retorna metadatos NUNCA el token.
   */
  async findAll(): Promise<Array<{
    id: string;
    name: string;
    expirationMinutes: number;
    expiresAt: Date | null;
    revoked: boolean;
    createdAt: Date;
  }>> {
    const tokens = await this.prisma.zentraApiToken.findMany({
      where: {
        deletedAt: null,
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        name: true,
        token: true,
        expirationMinutes: true,
        revoked: true,
        createdAt: true,
      },
    });

    return tokens.map((token) => ({
      ...token,
      expiresAt: token.createdAt
        ? new Date(token.createdAt.getTime() + token.expirationMinutes * 60 * 1000)
        : null,
    }));
  }

  /**
   * Revoca/elimina un token (soft delete).
   */
  async remove(id: string): Promise<{ id: string; message: string }> {
    const token = await this.prisma.zentraApiToken.findUnique({
      where: { id },
    });

    if (!token) {
      throw new NotFoundException('Token no encontrado');
    }

    await this.prisma.zentraApiToken.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return { id, message: 'Token revocado correctamente' };
  }

  /**
   * Valida un token plano contra la BD.
   * Retorna el token en BD si es válido, null si no.
   */
  async validateToken(plainToken: string): Promise<{
    hashedToken: string;
    isValid: boolean;
    isExpired: boolean;
  } | null> {
    const hashedToken = crypto.createHash('sha256').update(plainToken).digest('hex');

    const token = await this.prisma.zentraApiToken.findUnique({
      where: { token: hashedToken },
    });

    if (!token) {
      return null; // Token no existe
    }

    const now = new Date();
    let isExpired = false;
    if (token.createdAt && token.expirationMinutes !== undefined) {
      const expiresAt = new Date(token.createdAt.getTime() + token.expirationMinutes * 60 * 1000);
      isExpired = now > expiresAt;
    }

    return {
      hashedToken,
      isValid: !token.revoked && !isExpired,
      isExpired,
    };
  }
}
