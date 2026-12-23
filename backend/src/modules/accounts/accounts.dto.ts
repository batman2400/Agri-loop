import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class DemoTokenDto {
  @ApiProperty({ example: 'nimali@demo.agriloop.lk' })
  @IsEmail()
  email: string;
}

export class CreateOrganizationDto {
  @ApiProperty({ example: 'Colombo Greens Collective (Demo)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiProperty({ enum: ['VENDOR', 'RECIPIENT'] })
  @IsEnum(['VENDOR', 'RECIPIENT'])
  organizationType: 'VENDOR' | 'RECIPIENT';

  @ApiProperty({ example: 'dehiwala' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  areaKey: string;

  @ApiProperty({ example: 'DEMO-PV-99100' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  registrationDetails: string;

  @ApiProperty({ example: '+94 11 000 0999' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  contactNumber: string;

  @ApiProperty({ example: '12 Example Road, Dehiwala (fictional)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  operatingAddress: string;

  @ApiProperty({ example: 'Redirecting surplus bakery items for local collection.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  activityDescription: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  photoAssetIds?: string[];
}

export class ReviewOrganizationDto {
  @ApiProperty({ enum: ['APPROVED', 'DECLINED', 'SUSPENDED'] })
  @IsEnum(['APPROVED', 'DECLINED', 'SUSPENDED'])
  decision: 'APPROVED' | 'DECLINED' | 'SUSPENDED';

  @ApiProperty({ example: 'Verified fictional registration details.' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class AddMemberDto {
  @ApiProperty({ example: 'kavindi@demo.agriloop.lk' })
  @IsEmail()
  email: string;

  @ApiProperty({ enum: ['MANAGER', 'STAFF', 'COLLECTOR'] })
  @IsEnum(['MANAGER', 'STAFF', 'COLLECTOR'])
  role: 'MANAGER' | 'STAFF' | 'COLLECTOR';
}

export class ChangeMemberRoleDto {
  @ApiProperty({ enum: ['MANAGER', 'STAFF', 'COLLECTOR'] })
  @IsEnum(['MANAGER', 'STAFF', 'COLLECTOR'])
  role: 'MANAGER' | 'STAFF' | 'COLLECTOR';
}

export class TransferOwnershipDto {
  @ApiProperty({ description: 'Active member profile ID receiving ownership' })
  @IsUUID('4')
  newOwnerProfileId: string;

  @ApiProperty({ example: 'Handing over operations to lead manager.' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}

export class CreateVendorDto {
  @ApiProperty({ enum: ['PERSONAL', 'ORGANIZATION'] })
  @IsEnum(['PERSONAL', 'ORGANIZATION'])
  ownerType: 'PERSONAL' | 'ORGANIZATION';

  @ApiPropertyOptional({ description: 'Required when ownerType is ORGANIZATION' })
  @IsOptional()
  @IsUUID('4')
  organizationId?: string;

  @ApiProperty({ example: 'Nimali Home Garden (Demo)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  publicDisplayName: string;

  @ApiProperty({ example: 'nugegoda' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  areaKey: string;

  @ApiPropertyOptional({ example: 'Fresh seasonal produce packed for pickup.' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  bio?: string;
}

export class SubmitPersonalVerificationDto {
  @ApiProperty({ example: 'Kavindi Gunawardena' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName: string;

  @ApiProperty({ example: '+94 77 000 0123' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  contactNumber: string;

  @ApiProperty({ example: '45 Demo Lane, Maharagama (fictional)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(240)
  operatingAddress: string;

  @ApiProperty({ example: 'Home orchard selling wholesale seasonal fruit lots.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  activityDescription: string;

  @ApiPropertyOptional({ example: 'Optional fictional registration ref' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  registrationDetails?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  photoAssetIds?: string[];
}

export class ReviewVendorVerificationDto {
  @ApiProperty({ enum: ['APPROVED', 'DECLINED'] })
  @IsEnum(['APPROVED', 'DECLINED'])
  decision: 'APPROVED' | 'DECLINED';

  @ApiProperty({ example: 'Demo review completed.' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;
}
