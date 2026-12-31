import { handlePreview } from './preview.ts';
import { handleScan } from './scan.ts';

export const routes = { '/api/scan': handleScan, '/api/preview': handlePreview };
