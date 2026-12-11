import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  createProfileSchema,
  updateProfileSchema,
  type CreateProfileDto,
  type UpdateProfileDto,
} from '@dating/shared';
import { ForbiddenMessage, Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { uuidPipe } from '../common/pipes/uuid.pipe';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import type { UploadedImage } from '../files/file-storage.service';
import { ProfileCardService } from '../recommendations/profile-card.service';
import { PHOTO_FIELD, PhotoUploadErrorsInterceptor } from './photo-upload-errors.interceptor';
import { ProfileStatsService } from './profile-stats.service';
import { ProfilesService } from './profiles.service';

/** Текст 403, коли адміністратор намагається створити анкету або завантажити фото. */
export const ADMIN_NO_PROFILE = 'Адміністратор не створює анкету';
/** Текст 403, коли адміністратор відкриває чужу анкету: у нього немає своєї. */
export const ADMIN_NO_VIEW = 'Переглядати анкети можуть лише користувачі';

/** /api/profiles — анкета, редагування, фото, видалення профілю (UC-04, UC-06, UC-15, UC-16; FR-6…FR-8, FR-13, FR-24). */
@Controller('profiles')
export class ProfilesController {
  constructor(
    private readonly profilesService: ProfilesService,
    private readonly profileCards: ProfileCardService,
    private readonly profileStats: ProfileStatsService,
  ) {}

  /** UC-15: POST /api/profiles/me -> 201 ProfileView; 409 — анкета вже є, 400 — немає фото. */
  @Post('me')
  @Roles('USER') // анкета для знайомств — лише для звичайних користувачів
  @ForbiddenMessage(ADMIN_NO_PROFILE)
  create(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(createProfileSchema)) dto: CreateProfileDto,
  ) {
    return this.profilesService.createProfile(user.sub, dto);
  }

  /** GET /api/profiles/me -> 200 ProfileView; 404 — анкету ще не створено. */
  @Get('me')
  getMine(@CurrentUser() user: JwtPayload) {
    return this.profilesService.getProfileView(user.sub);
  }

  /**
   * Статистика профілю за тиждень і заповненість анкети (макет 09) -> 200 ProfileStats; 404 — анкети немає.
   * Двосегментний шлях me/stats і так не збігається з :userId, але оголошуємо його до :userId,
   * як і решту маршрутів 'me'.
   */
  @Get('me/stats')
  @Roles('USER')
  stats(@CurrentUser() user: JwtPayload) {
    return this.profileStats.stats(user.sub);
  }

  /**
   * UC-06: GET /api/profiles/:userId -> 200 ProfileDetails.
   * Оголошено після маршрутів 'me', тож /profiles/me сюди не потрапляє; не-UUID -> 400.
   */
  @Get(':userId')
  @Roles('USER')
  @ForbiddenMessage(ADMIN_NO_VIEW)
  getOne(
    @CurrentUser() user: JwtPayload,
    @Param('userId', uuidPipe('Некоректний ідентифікатор анкети')) userId: string,
  ) {
    return this.profileCards.details(user.sub, userId);
  }

  /** UC-04: PATCH /api/profiles/me (лише змінені поля) -> 200 ProfileView. */
  @Patch('me')
  update(
    @CurrentUser() user: JwtPayload,
    @Body(new ZodValidationPipe(updateProfileSchema)) dto: UpdateProfileDto,
  ) {
    return this.profilesService.updateProfile(user.sub, dto);
  }

  /** UC-16: DELETE /api/profiles/me -> 204; акаунт і все пов'язане видаляються назавжди. */
  @Delete('me')
  @Roles('USER') // адміністратор лишається в системі: його обліковий запис не видаляється
  @ForbiddenMessage('Обліковий запис адміністратора не можна видалити')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: JwtPayload) {
    return this.profilesService.deleteAccount(user.sub);
  }

  /** GET /api/profiles/me/photos -> 200 [{ id, url, position }] за position; анкета не потрібна. */
  @Get('me/photos')
  listPhotos(@CurrentUser() user: JwtPayload) {
    return this.profilesService.listPhotos(user.sub);
  }

  /**
   * POST /api/profiles/me/photos (multipart/form-data, поле "photo") -> 201 { id, url, position }.
   * FileInterceptor (multer) читає файл у пам'ять з лімітом розміру з MulterModule;
   * PhotoUploadErrorsInterceptor стоїть першим, щоб перехопити його помилку 413.
   */
  @Post('me/photos')
  @Roles('USER') // фото — частина анкети; адміністратор її не має
  @ForbiddenMessage(ADMIN_NO_PROFILE)
  @UseInterceptors(PhotoUploadErrorsInterceptor, FileInterceptor(PHOTO_FIELD))
  uploadPhoto(
    @CurrentUser() user: JwtPayload,
    // Власний тип замість Express.Multer.File — щоб не додавати @types/multer
    @UploadedFile() file: UploadedImage | undefined,
  ) {
    return this.profilesService.addPhoto(user.sub, file);
  }

  /** DELETE /api/profiles/me/photos/:id -> 204; чуже або неіснуюче фото -> 404. */
  @Delete('me/photos/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  deletePhoto(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.profilesService.deletePhoto(user.sub, id);
  }

  /** PATCH /api/profiles/me/photos/:id/main -> 200 [фото за position]; вибране стає першим. */
  @Patch('me/photos/:id/main')
  setMainPhoto(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.profilesService.setMainPhoto(user.sub, id);
  }
}
