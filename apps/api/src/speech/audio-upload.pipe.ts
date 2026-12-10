import { BadRequestException, HttpStatus, Injectable, type PipeTransform } from '@nestjs/common';
import { CodedHttpException } from '../common/coded-http.exception';
import { detectAudioFormat, formatFromMimeType } from './audio-format';
import { UNSUPPORTED_AUDIO_CODE } from './speech.constants';
import type { AudioUpload } from './speech.types';

/** The part of multer's file this pipe reads (memory storage always fills `buffer`). */
export interface UploadedFileLike {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

const UNSUPPORTED_MESSAGE =
  'Unsupported audio. Send audio/webm, audio/ogg, audio/mp4, audio/mpeg or audio/wav.';

/**
 * Turns the multer file into an AudioUpload. The declared MIME type is only a claim: the file's
 * magic bytes must name the same format, otherwise the upload is refused with 415.
 */
@Injectable()
export class AudioUploadPipe implements PipeTransform<UploadedFileLike | undefined, AudioUpload> {
  transform(file: UploadedFileLike | undefined): AudioUpload {
    if (!file) {
      throw new BadRequestException('Field "audio" with the audio file is required');
    }
    const declared = formatFromMimeType(file.mimetype);
    const detected = file.size > 0 ? detectAudioFormat(file.buffer) : null;
    if (declared === null || detected === null || declared !== detected) {
      throw new CodedHttpException(
        HttpStatus.UNSUPPORTED_MEDIA_TYPE,
        UNSUPPORTED_AUDIO_CODE,
        UNSUPPORTED_MESSAGE,
      );
    }
    return { buffer: file.buffer, format: detected };
  }
}
