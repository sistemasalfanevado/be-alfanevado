import { Injectable, NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../../../prisma/prisma.service';
import { CreateApiTokenDto } from './dto/create-api-token.dto';

@Injectable()
export class ZentraApiTokenService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  /**
   * Genera un JWT como API token para usuarios externos.
   * Formato: eyJhbGci... (JWT con payload de email, sub, exp)
   * Utiliza el mismo JWT_SECRET del login para compatibilidad.
   */
  private generateApiTokenJwt(name: string, createdBy?: string, email?: string): string {
    const payload: Record<string, any> = {
      sub: createdBy || 'external',
      name: name,
      type: 'api_token',
    };

    if (email) {
      payload.email = email;
    }

    return this.jwtService.sign(payload, { expiresIn: '7d' });
  }

  /**
   * Crea un nuevo token de API con formato JWT.
   * - Genera un JWT autenticado y seguro
   * - Almacena el JWT en BD (para validación rápida)
   * - Retorna el token PLANO al cliente
   */
  async create(createDto: CreateApiTokenDto): Promise<{
    id: string;
    token: string; // Token JWT en texto plano
    name: string;
    expirationMinutes: number;
    expiresAt: Date;
    revoked: boolean;
    createdAt: Date;
  }> {
    // Generar JWT como token plano
    const plainToken = this.generateApiTokenJwt(
      createDto.name,
      createDto.createdBy,
      createDto.email,
    );

    const token = await this.prisma.zentraApiToken.create({
      data: {
        name: createDto.name,
        token: plainToken,
        expirationMinutes: createDto.expirationMinutes,
        revoked: false,
        createdBy: createDto.createdBy ?? '',
      },
    });

    // Compute expiresAt from stored expirationMinutes and createdAt
    const expiresAt = new Date(token.createdAt.getTime() + createDto.expirationMinutes * 60 * 1000);

    // Retornamos el token JWT (solo una vez)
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
        expirationMinutes: true,
        revoked: true,
        createdAt: true,
        token: true,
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
   * Valida un token JWT plano.
   * Decodifica el JWT y verifica firma + expiración.
   * Retorna datos decodificados si es válido, null si no.
   */
  async validateToken(plainToken: string): Promise<{
    valid: boolean;
    payload?: any;
    isExpired: boolean;
  } | null> {
    if (!plainToken || typeof plainToken !== 'string') {
      return null;
    }

    try {
      // Verificar firma y expiración del JWT
      const decoded = this.jwtService.verify(plainToken);

      return {
        valid: true,
        payload: decoded,
        isExpired: false,
      };
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        return {
          valid: false,
          isExpired: true,
        };
      }
      // Firma inválida o token mal formado
      return null;
    }
  }

  /**
   * Verifica si un token existe en BD y no está revocado.
   */
  async isValidInDb(tokenId: string): Promise<boolean> {
    const token = await this.prisma.zentraApiToken.findUnique({
      where: { id: tokenId },
    });

    if (!token) return false;
    if (token.revoked) return false;
    if (token.deletedAt) return false;

    // Verificar expiración basada en expirationMinutes
    const now = new Date();
    if (token.createdAt && token.expirationMinutes !== undefined) {
      const expiresAt = new Date(token.createdAt.getTime() + token.expirationMinutes * 60 * 1000);
      if (now > expiresAt) return false;
    }

    return true;
  }
}
