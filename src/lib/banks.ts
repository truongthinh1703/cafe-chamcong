export interface BankOption {
  bin: string;
  shortName: string;
  name: string;
}

export const VIETNAM_BANKS: BankOption[] = [
  { bin: '970422', shortName: 'MB', name: 'MB Bank (Quân Đội)' },
  { bin: '970436', shortName: 'VCB', name: 'Vietcombank' },
  { bin: '970407', shortName: 'TCB', name: 'Techcombank' },
  { bin: '970418', shortName: 'BIDV', name: 'BIDV' },
  { bin: '970415', shortName: 'ICB', name: 'VietinBank' },
  { bin: '970416', shortName: 'ACB', name: 'ACB' },
  { bin: '970432', shortName: 'VPB', name: 'VPBank' },
  { bin: '970423', shortName: 'TPB', name: 'TPBank' },
  { bin: '970403', shortName: 'STB', name: 'Sacombank' },
  { bin: '970405', shortName: 'VBA', name: 'Agribank' },
  { bin: '970441', shortName: 'VIB', name: 'VIB' },
  { bin: '970437', shortName: 'HDB', name: 'HDBank' },
  { bin: '970448', shortName: 'OCB', name: 'OCB' },
  { bin: '970443', shortName: 'SHB', name: 'SHB' },
  { bin: '970426', shortName: 'MSB', name: 'MSB' },
  { bin: '970431', shortName: 'EIB', name: 'Eximbank' },
  { bin: '970440', shortName: 'SEAB', name: 'SeABank' },
  { bin: '546034', shortName: 'CAKE', name: 'Cake by VPBank' },
  { bin: '963388', shortName: 'TIMO', name: 'Timo Digital Bank' },
];

export function removeVietnameseTones(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildVietQrUrl(params: {
  bankBin?: string | null;
  accountNumber?: string | null;
  accountName?: string | null;
  amount: number;
  description: string;
}): string | null {
  if (!params.bankBin || !params.accountNumber || params.amount <= 0) return null;
  const bin = params.bankBin.trim();
  const acc = params.accountNumber.replace(/\s+/g, '');
  const amount = Math.round(params.amount);
  const addInfo = encodeURIComponent(removeVietnameseTones(params.description).slice(0, 50));
  const accountName = params.accountName
    ? `&accountName=${encodeURIComponent(removeVietnameseTones(params.accountName).toUpperCase())}`
    : '';
  return `https://img.vietqr.io/image/${bin}-${acc}-compact2.png?amount=${amount}&addInfo=${addInfo}${accountName}`;
}
