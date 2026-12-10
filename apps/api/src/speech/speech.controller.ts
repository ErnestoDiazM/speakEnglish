import {
  Controller,
  HttpCode,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { normalizeClientIp } from '../common/client-tracker';
import { AudioContentLengthGuard } from './audio-content-length.guard';
import { AudioUploadPipe } from './audio-upload.pipe';
import { TranscriptionResponseDto } from './dto/transcription-response.dto';
import { AUDIO_FIELD, MAX_AUDIO_BYTES } from './speech.constants';
import { SpeechService } from './speech.service';
import type { AudioUpload } from './speech.types';
import { TranscribeConcurrencyGuard } from './transcribe-concurrency.guard';
import { TranscribeSlotInterceptor } from './transcribe-slot.interceptor';

@Controller('transcribe')
export class SpeechController {
  constructor(private readonly speech: SpeechService) {}

  /**
   * Multipart upload kept in memory (multer's default storage: nothing touches the disk) with a
   * single `audio` file and no other fields. Before multer reads anything, two guards run: the
   * Content-Length check (413) and the client's concurrency slot (429), which is
   * held until the transcription ends even if the client disconnects. Multer errors (oversized
   * file, extra parts) become HttpExceptions and go through the global filter. The stricter
   * per-route limit is the named `transcribe` throttler (see AppModule).
   */
  @Post()
  @HttpCode(200)
  @UseGuards(AudioContentLengthGuard, TranscribeConcurrencyGuard)
  @UseInterceptors(
    FileInterceptor(AUDIO_FIELD, {
      limits: { fileSize: MAX_AUDIO_BYTES, files: 1, fields: 0, parts: 2 },
    }),
    TranscribeSlotInterceptor,
  )
  async transcribe(
    @UploadedFile(AudioUploadPipe) audio: AudioUpload,
    @Req() request: Request,
  ): Promise<TranscriptionResponseDto> {
    const transcription = await this.speech.transcribe(audio, normalizeClientIp(request.ip));
    return TranscriptionResponseDto.fromTranscription(transcription);
  }
}
