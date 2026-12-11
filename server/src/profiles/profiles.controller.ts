import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import type { UploadedImage } from '../files/file-storage.service';
import { PhotoUploadErrorsInterceptor } from './photo-upload-errors.interceptor';
import { ProfilesService } from './profiles.service';

/** /api/profiles — анкета, редагування, фото, видалення профілю (UC-04, UC-06, UC-15, UC-16; FR-6…FR-8, FR-13, FR-24). */
@Controller('profiles')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  /**
   * POST /api/profiles/me/photos (multipart/form-data, поле "photo") -> 201 { id, url, position }.
   * FileInterceptor (multer) читає файл у пам'ять з лімітом розміру з MulterModule;
   * PhotoUploadErrorsInterceptor стоїть першим, щоб перехопити його помилку 413.
   */
  @Post('me/photos')
  @UseInterceptors(PhotoUploadErrorsInterceptor, FileInterceptor('photo'))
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
