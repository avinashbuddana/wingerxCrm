export type RestaurantProspectFieldKey =
  | 'name'
  | 'domain'
  | 'phone'
  | 'email'
  | 'city'
  | 'country'
  | 'sourceId';

export type RestaurantColumnMapping = Partial<
  Record<RestaurantProspectFieldKey, string>
>;

export type ParsedCsvFile = {
  headers: string[];
  rows: Record<string, string>[];
};

export type NormalizedRestaurantProspect = {
  name: string;
  domain: string;
  phone: string;
  email: string;
  city: string;
  country: string;
  sourceId: string;
  sourceFileName: string;
  importedAt: string;
};

export type EvaluatedRestaurantRowStatus = 'new' | 'duplicate' | 'invalid';

export type EvaluatedRestaurantRow = {
  rowNumber: number;
  status: EvaluatedRestaurantRowStatus;
  rawRow: Record<string, string>;
  normalized: NormalizedRestaurantProspect;
  errors: string[];
  duplicateReason?: string;
};

export type RestaurantCsvEvaluationSummary = {
  fileName: string;
  totalRows: number;
  newRows: EvaluatedRestaurantRow[];
  duplicateRows: EvaluatedRestaurantRow[];
  invalidRows: EvaluatedRestaurantRow[];
  allRows: EvaluatedRestaurantRow[];
};

const COUNTRY_NAME_TO_ISO: Record<string, string> = {
  INDIA: 'IN',
  IN: 'IN',
  IND: 'IN',
  'UNITED STATES': 'US',
  USA: 'US',
  US: 'US',
  'UNITED KINGDOM': 'GB',
  UK: 'GB',
  GB: 'GB',
  CANADA: 'CA',
  CA: 'CA',
  AUSTRALIA: 'AU',
  AU: 'AU',
  UAE: 'AE',
  'UNITED ARAB EMIRATES': 'AE',
  SINGAPORE: 'SG',
  SG: 'SG',
};

const COUNTRY_DIALING_CODE: Record<string, string> = {
  IN: '+91',
  US: '+1',
  CA: '+1',
  GB: '+44',
  AU: '+61',
  AE: '+971',
  SG: '+65',
};

const HEADER_ALIASES: Record<RestaurantProspectFieldKey, string[]> = {
  name: [
    'restaurant name',
    'restaurant',
    'name',
    'business name',
    'outlet name',
    'company',
    'company name',
  ],
  domain: ['website', 'domain', 'url', 'web', 'site', 'website url'],
  phone: [
    'phone',
    'phone number',
    'mobile',
    'contact number',
    'telephone',
    'tel',
    'whatsapp',
  ],
  email: ['email', 'email address', 'e-mail', 'contact email', 'business email'],
  city: ['city', 'town', 'location', 'market'],
  country: ['country', 'country code', 'nation'],
  sourceId: [
    'source id',
    'outlet id',
    'external id',
    'id',
    'lead id',
    'prospect id',
  ],
};

const parseCsvLine = (line: string): string[] => {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  values.push(current.trim());
  return values;
};

export const parseCsvText = (csvText: string): ParsedCsvFile => {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = parseCsvLine(lines[0]).map((header, index) =>
    index === 0 ? header.replace(/^\uFEFF/, '') : header,
  );

  const rows = lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    const row: Record<string, string> = {};

    headers.forEach((header, idx) => {
      row[header] = (cells[idx] ?? '').trim();
    });

    return row;
  });

  return { headers, rows };
};

export const parseCsvFile = async (file: File): Promise<ParsedCsvFile> => {
  const text = await file.text();
  return parseCsvText(text);
};

export const autoDetectColumnMapping = (
  headers: string[],
): RestaurantColumnMapping => {
  const mapping: RestaurantColumnMapping = {};

  (Object.keys(HEADER_ALIASES) as RestaurantProspectFieldKey[]).forEach(
    (fieldKey) => {
      const aliases = HEADER_ALIASES[fieldKey];
      const matchedHeader = headers.find((header) =>
        aliases.includes(header.trim().toLowerCase()),
      );

      if (matchedHeader) {
        mapping[fieldKey] = matchedHeader;
      }
    },
  );

  return mapping;
};

export const normalizeCountryCode = (
  rawCountry: string | undefined,
  defaultCountry = 'IN',
): string => {
  const cleaned = (rawCountry ?? '').trim().toUpperCase();
  if (!cleaned) {
    return defaultCountry.toUpperCase();
  }

  return COUNTRY_NAME_TO_ISO[cleaned] ?? cleaned;
};

export const normalizeDomain = (rawDomain: string | undefined): string => {
  const trimmed = (rawDomain ?? '').trim().toLowerCase();
  if (!trimmed) return '';

  return trimmed
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .trim();
};

export const normalizeEmail = (rawEmail: string | undefined): string => {
  return (rawEmail ?? '').trim().toLowerCase();
};

export const isValidEmail = (email: string): boolean => {
  if (!email) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
};

export const normalizePhone = (
  rawPhone: string | undefined,
  countryCode: string,
): { normalized: string; valid: boolean } => {
  const raw = (rawPhone ?? '').trim();
  if (!raw) {
    return { normalized: '', valid: true };
  }

  const hasPlus = raw.startsWith('+');
  const digitsOnly = raw.replace(/\D/g, '');

  if (digitsOnly.length < 7 || digitsOnly.length > 15) {
    return { normalized: raw, valid: false };
  }

  if (hasPlus) {
    return { normalized: `+${digitsOnly}`, valid: true };
  }

  const dialCode = COUNTRY_DIALING_CODE[countryCode] ?? '+91';
  const strippedLeadingZero = digitsOnly.replace(/^0+/, '');

  if (
    countryCode === 'IN' &&
    strippedLeadingZero.length === 12 &&
    strippedLeadingZero.startsWith('91')
  ) {
    return { normalized: `+${strippedLeadingZero}`, valid: true };
  }

  if (strippedLeadingZero.length >= 7 && strippedLeadingZero.length <= 11) {
    return { normalized: `${dialCode}${strippedLeadingZero}`, valid: true };
  }

  return { normalized: `+${digitsOnly}`, valid: true };
};

const buildNameCityKey = (name: string, city: string): string => {
  const cleanName = name.trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanCity = city.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!cleanName || !cleanCity) return '';
  return `${cleanName}::${cleanCity}`;
};

const extractFieldValue = (
  record: Record<string, unknown>,
  candidates: string[],
): string => {
  for (const key of candidates) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
    if (value && typeof value === 'object') {
      const nested = value as Record<string, unknown>;
      if (typeof nested.primaryLinkUrl === 'string' && nested.primaryLinkUrl) {
        return nested.primaryLinkUrl;
      }
      if (
        typeof nested.primaryPhoneNumber === 'string' &&
        nested.primaryPhoneNumber
      ) {
        return nested.primaryPhoneNumber;
      }
      if (typeof nested.primaryEmail === 'string' && nested.primaryEmail) {
        return nested.primaryEmail;
      }
    }
  }
  return '';
};

export const evaluateRestaurantCsvRows = ({
  fileName,
  rows,
  mapping,
  existingRecords,
  defaultCountry = 'IN',
}: {
  fileName: string;
  rows: Record<string, string>[];
  mapping: RestaurantColumnMapping;
  existingRecords: Record<string, unknown>[];
  defaultCountry?: string;
}): RestaurantCsvEvaluationSummary => {
  const importedAt = new Date().toISOString();

  const seenDomains = new Set<string>();
  const seenPhones = new Set<string>();
  const seenNameCity = new Set<string>();

  existingRecords.forEach((record) => {
    const existingCountry = normalizeCountryCode(
      extractFieldValue(record, ['country', 'market']),
      defaultCountry,
    );
    const existingDomain = normalizeDomain(
      extractFieldValue(record, ['domain', 'website', 'domainName']),
    );
    const existingPhone = normalizePhone(
      extractFieldValue(record, ['phone', 'phoneNumber']),
      existingCountry,
    ).normalized;
    const existingName = extractFieldValue(record, ['name', 'restaurantName']);
    const existingCity = extractFieldValue(record, ['city', 'location']);
    const existingNameCity = buildNameCityKey(existingName, existingCity);

    if (existingDomain) seenDomains.add(existingDomain);
    if (existingPhone) seenPhones.add(existingPhone);
    if (existingNameCity) seenNameCity.add(existingNameCity);
  });

  const newRows: EvaluatedRestaurantRow[] = [];
  const duplicateRows: EvaluatedRestaurantRow[] = [];
  const invalidRows: EvaluatedRestaurantRow[] = [];
  const allRows: EvaluatedRestaurantRow[] = [];

  rows.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    const getMapped = (key: RestaurantProspectFieldKey): string => {
      const header = mapping[key];
      return header ? (rawRow[header] ?? '').trim() : '';
    };

    const name = getMapped('name');
    const country = normalizeCountryCode(getMapped('country'), defaultCountry);
    const domain = normalizeDomain(getMapped('domain'));
    const email = normalizeEmail(getMapped('email'));
    const phoneCheck = normalizePhone(getMapped('phone'), country);
    const city = getMapped('city');
    const sourceId = getMapped('sourceId');

    const errors: string[] = [];
    if (!name) {
      errors.push('Missing required Restaurant Name');
    }
    if (email && !isValidEmail(email)) {
      errors.push(`Invalid email format: ${email}`);
    }
    if (!phoneCheck.valid) {
      errors.push(`Invalid phone number: ${getMapped('phone')}`);
    }

    const normalized: NormalizedRestaurantProspect = {
      name,
      domain,
      phone: phoneCheck.normalized,
      email,
      city,
      country,
      sourceId,
      sourceFileName: fileName,
      importedAt,
    };

    if (errors.length > 0) {
      const evaluated: EvaluatedRestaurantRow = {
        rowNumber,
        status: 'invalid',
        rawRow,
        normalized,
        errors,
      };
      invalidRows.push(evaluated);
      allRows.push(evaluated);
      return;
    }

    const nameCityKey = buildNameCityKey(name, city);
    let duplicateReason: string | undefined;

    if (domain && seenDomains.has(domain)) {
      duplicateReason = `Duplicate website domain (${domain})`;
    } else if (phoneCheck.normalized && seenPhones.has(phoneCheck.normalized)) {
      duplicateReason = `Duplicate phone (${phoneCheck.normalized})`;
    } else if (nameCityKey && seenNameCity.has(nameCityKey)) {
      duplicateReason = `Duplicate restaurant + city (${name}, ${city})`;
    }

    if (duplicateReason) {
      const evaluated: EvaluatedRestaurantRow = {
        rowNumber,
        status: 'duplicate',
        rawRow,
        normalized,
        errors: [],
        duplicateReason,
      };
      duplicateRows.push(evaluated);
      allRows.push(evaluated);
      return;
    }

    if (domain) seenDomains.add(domain);
    if (phoneCheck.normalized) seenPhones.add(phoneCheck.normalized);
    if (nameCityKey) seenNameCity.add(nameCityKey);

    const evaluated: EvaluatedRestaurantRow = {
      rowNumber,
      status: 'new',
      rawRow,
      normalized,
      errors: [],
    };
    newRows.push(evaluated);
    allRows.push(evaluated);
  });

  return {
    fileName,
    totalRows: rows.length,
    newRows,
    duplicateRows,
    invalidRows,
    allRows,
  };
};

const escapeCsvCell = (value: string): string => {
  if (value.includes('"') || value.includes(',') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
};

export const buildErrorCsvContent = (
  headers: string[],
  invalidRows: EvaluatedRestaurantRow[],
): string => {
  const outputHeaders = ['Row Number', ...headers, 'Validation Errors'];
  const lines = [outputHeaders.map(escapeCsvCell).join(',')];

  invalidRows.forEach((item) => {
    const rowValues = [
      String(item.rowNumber),
      ...headers.map((header) => item.rawRow[header] ?? ''),
      item.errors.join('; '),
    ];
    lines.push(rowValues.map(escapeCsvCell).join(','));
  });

  return lines.join('\n');
};
