import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'হ্যালো বিশ্ব!';
  }
}
