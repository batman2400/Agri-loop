import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';
import { CategoriesQueryDto, ListOffersQueryDto } from './listings.dto';

/** Short shared-cache window for public catalog metadata only (docs/03 "Access and deployment"). */
const PUBLIC_CACHE = 'public, max-age=0, s-maxage=10, stale-while-revalidate=30';

@ApiTags('Public catalog')
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('areas')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({ summary: 'Demo pickup areas for manual area selection' })
  areas() {
    return this.catalog.areas();
  }

  @Get('categories')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Active category policies (latest version) used by publish forms and filters' })
  categories(@Query() query: CategoriesQueryDto) {
    return this.catalog.categories(query.stream);
  }

  @Get('offers')
  @Header('Cache-Control', PUBLIC_CACHE)
  @ApiOperation({
    summary:
      'Public active offers (pages of 20 ordered by earliest pickup end then ID). Hides private contacts, directions and exhausted offers.',
  })
  listOffers(@Query() query: ListOffersQueryDto) {
    return this.catalog.listOffers(query);
  }

  @Get('offers/:id')
  @Header('Cache-Control', PUBLIC_CACHE)
  @ApiOperation({
    summary:
      'Public offer detail. Unavailable offers return availability.state=UNAVAILABLE with nearby alternatives instead of an error.',
  })
  getOffer(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.getOffer(id);
  }

  @Get('vendors/:id')
  @Header('Cache-Control', PUBLIC_CACHE)
  @ApiOperation({ summary: 'Public vendor profile with currently available offers (no contacts or directions)' })
  getVendor(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.getVendor(id);
  }

  @Get('catalog/sitemap')
  @Header('Cache-Control', PUBLIC_CACHE)
  @ApiOperation({ summary: 'Eligible active offer and public vendor IDs for XML sitemap generation' })
  sitemap() {
    return this.catalog.sitemapEntries();
  }
}
