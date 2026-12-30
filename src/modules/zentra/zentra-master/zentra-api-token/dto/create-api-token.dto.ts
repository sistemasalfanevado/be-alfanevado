import { IsString, IsInt, Min, IsOptional } from 'class-validator';

export class CreateApiTokenDto {
  @IsString()
  name!: string; // Nombre descriptivo: "Proveedor XYZ - API Access"

  @IsInt()
  @Min(1)
  expirationMinutes!: number; // Duración en minutos (ej: 60, 1440, 43200)

  @IsOptional()
  @IsString()
  createdBy?: string; // ID del usuario que lo crea
}
