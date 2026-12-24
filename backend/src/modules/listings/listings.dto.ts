import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

const numberToString = ({ value }: { value: unknown }) =>
  typeof value === 'number' ? value.toString() : value;
const DECIMAL = /^\d+(\.\d+)?$/;

export class CreateListingDto {
  @ApiProperty({ description: 'Vendor profile that owns the offer. The acting context must match its owner.' })
  @IsUUID('4')
  vendorId: string;

  @ApiProperty({ enum: ['RETAIL', 'WHOLESALE'] })
  @IsEnum(['RETAIL', 'WHOLESALE'])
  stream: 'RETAIL' | 'WHOLESALE';

  @ApiProperty({ enum: ['SALE', 'DONATION'] })
  @IsEnum(['SALE', 'DONATION'])
  mode: 'SALE' | 'DONATION';

  @ApiPropertyOptional({ description: 'Active category policy code, e.g. retail-bakery.' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  categoryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ description: 'Unique supplier lot reference. Generated when omitted.' })
  @IsOptional()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_\-./]{2,59}$/, {
    message: 'lotRef must be 3–60 characters: letters, numbers and _ - . /',
  })
  lotRef?: string;

  @ApiPropertyOptional({ description: 'Bundles (whole numbers) for retail, kilograms with up to 3 decimals for wholesale.' })
  @IsOptional()
  @Transform(numberToString)
  @Matches(DECIMAL, { message: 'quantity must be a non-negative decimal number' })
  quantity?: string;

  @ApiPropertyOptional({ description: 'LKR per bundle (retail) or per kg (wholesale), up to 2 decimals. Must be 0 or omitted for donations.' })
  @IsOptional()
  @Transform(numberToString)
  @Matches(DECIMAL, { message: 'priceLkr must be a non-negative decimal number' })
  priceLkr?: string;

  @ApiPropertyOptional({ description: 'Wholesale bulk minimum in kg (up to 3 decimals).' })
  @IsOptional()
  @Transform(numberToString)
  @Matches(DECIMAL, { message: 'minimumKg must be a non-negative decimal number' })
  minimumKg?: string;

  @ApiPropertyOptional({ enum: ['INSTANT', 'MANUAL'], description: 'Required for wholesale sales and donations. Frozen on publication.' })
  @IsOptional()
  @IsIn(['INSTANT', 'MANUAL'])
  confirmationPolicy?: 'INSTANT' | 'MANUAL';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  loadingNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  areaKey?: string;

  @ApiPropertyOptional({ description: 'Exact directions, revealed only to the confirmed collector.' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  privateDirections?: string;

  @ApiPropertyOptional({ description: 'ISO 8601 instant (UTC offset required). Displayed in Asia/Colombo.' })
  @IsOptional()
  @IsDateString()
  pickupStartAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  pickupEndAt?: string;

  @ApiPropertyOptional({ description: 'Defaults to the pickup end.' })
  @IsOptional()
  @IsDateString()
  eligibilityCutoffAt?: string;

  @ApiPropertyOptional({ description: 'Category-specific answers, e.g. { "allergenNote": "Contains gluten" }.' })
  @IsOptional()
  @IsObject()
  formDetails?: Record<string, string>;
}

/** Draft update: vendor and stream are fixed at creation and rejected here as unknown fields. */
export class UpdateListingDraftDto {
  @ApiProperty({ enum: ['SALE', 'DONATION'], required: false })
  @IsOptional()
  @IsEnum(['SALE', 'DONATION'])
  mode?: 'SALE' | 'DONATION';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  categoryCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_\-./]{2,59}$/, {
    message: 'lotRef must be 3–60 characters: letters, numbers and _ - . /',
  })
  lotRef?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(numberToString)
  @Matches(DECIMAL, { message: 'quantity must be a non-negative decimal number' })
  quantity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(numberToString)
  @Matches(DECIMAL, { message: 'priceLkr must be a non-negative decimal number' })
  priceLkr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(numberToString)
  @Matches(DECIMAL, { message: 'minimumKg must be a non-negative decimal number' })
  minimumKg?: string;

  @ApiPropertyOptional({ enum: ['INSTANT', 'MANUAL'] })
  @IsOptional()
  @IsIn(['INSTANT', 'MANUAL'])
  confirmationPolicy?: 'INSTANT' | 'MANUAL';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  loadingNotes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  areaKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  privateDirections?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  pickupStartAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  pickupEndAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  eligibilityCutoffAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  formDetails?: Record<string, string>;
}

export class ListOffersQueryDto {
  @ApiPropertyOptional({ description: 'Demo area key. Omit for all areas.' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  area?: string;

  @ApiPropertyOptional({ enum: ['RETAIL', 'WHOLESALE'], description: 'Defaults to RETAIL.' })
  @IsOptional()
  @IsEnum(['RETAIL', 'WHOLESALE'])
  stream?: 'RETAIL' | 'WHOLESALE';

  @ApiPropertyOptional({ enum: ['SALE', 'DONATION'], description: 'Free filter = DONATION, For sale = SALE. Omit for both.' })
  @IsOptional()
  @IsEnum(['SALE', 'DONATION'])
  mode?: 'SALE' | 'DONATION';

  @ApiPropertyOptional({ description: 'Category code filter.' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  @ApiPropertyOptional({ description: 'Food or vendor name search.' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ enum: ['ending', 'newest'], description: 'ending = earliest window end then id (default).' })
  @IsOptional()
  @IsIn(['ending', 'newest'])
  sort?: 'ending' | 'newest';

  @ApiPropertyOptional({ description: 'Opaque cursor returned as nextCursor.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  cursor?: string;
}

export class WithdrawListingDto {
  @ApiPropertyOptional({ description: 'Shown to affected participants in their activity feed.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class CategoriesQueryDto {
  @ApiPropertyOptional({ enum: ['RETAIL', 'WHOLESALE'] })
  @IsOptional()
  @IsEnum(['RETAIL', 'WHOLESALE'])
  stream?: 'RETAIL' | 'WHOLESALE';
}
