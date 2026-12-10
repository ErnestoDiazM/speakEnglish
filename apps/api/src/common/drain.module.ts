import { Global, Module } from '@nestjs/common';
import { DrainService } from './drain.service';

/** Global: the concurrency limiters of chat and transcribe and the readiness probe all use it. */
@Global()
@Module({
  providers: [DrainService],
  exports: [DrainService],
})
export class DrainModule {}
