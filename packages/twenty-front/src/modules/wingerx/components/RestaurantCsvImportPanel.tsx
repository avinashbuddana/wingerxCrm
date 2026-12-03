import { styled } from '@linaria/react';
import {
  type CountryCode,
  parsePhoneNumberFromString,
} from 'libphonenumber-js';
import Papa from 'papaparse';
import { useMemo, useState } from 'react';
import { themeCssVariables } from 'twenty-ui/theme-constants';

import { useCreateManyRecords } from '@/object-record/hooks/useCreateManyRecords';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { useWingerXObjectRecords } from '@/wingerx/hooks/useWingerXObjectRecords';
import { type WingerXRecord } from '@/wingerx/utils/wingerxRecordUtils';

// ==========================================
// 1. TYPES & CONSTANTS
// ==========================================

type RestaurantProspectFieldKey =
  | 'name'
  | 'businessPhone'
  | 'country'
  | 'businessEmail'
  | 'website'
  | 'market'
  | 'state'
  | 'category'
  | 'restaurantAddress'
  | 'sourceId';

type ColumnMapping = Partial<Record<RestaurantProspectFieldKey, string>>;

type ValidatedRestaurantRow = {
  rowNumber: number;
  status: 'NEW' | 'DUPLICATE' | 'INVALID';
  reason?: string;
  rawRow: Record<string, string>;
  payload?: {
    name: string;
    sourceId: string;
    market: string;
    state: string;
    category: string;
    businessPhone: string;
    businessEmail: string;
    website: string;
    restaurantAddress: string;
    permissionNotes: string;
    stage: string;
  };
};

type ImportPreviewSummary = {
  fileName: string;
  totalRows: number;
  newRows: ValidatedRestaurantRow[];
  duplicateRows: ValidatedRestaurantRow[];
  invalidRows: ValidatedRestaurantRow[];
};

const RESTAURANT_PROSPECT_OBJECT = {
  names: ['restaurantProspect', 'restaurantProspects'],
  labels: ['Restaurant prospect', 'Restaurant prospects'],
};

const EXISTING_PROSPECT_FIELDS = [
  'name',
  'market',
  'website',
  'businessPhone',
  'businessEmail',
  'sourceId',
];

const CRM_FIELD_OPTIONS: Array<{
  key: RestaurantProspectFieldKey;
  label: string;
  required?: boolean;
}> = [
  { key: 'name', label: 'Restaurant Name', required: true },
  { key: 'businessPhone', label: 'Business Phone', required: true },
  { key: 'country', label: 'Country (e.g. IN, US)' },
  { key: 'businessEmail', label: 'Business Email' },
  { key: 'website', label: 'Website / Domain' },
  { key: 'market', label: 'City / Market' },
  { key: 'state', label: 'State' },
  { key: 'category', label: 'Category' },
  { key: 'restaurantAddress', label: 'Address' },
  { key: 'sourceId', label: 'Source ID' },
];

const HEADER_ALIASES: Record<RestaurantProspectFieldKey, string[]> = {
  name: [
    'restaurant',
    'restaurant name',
    'name',
    'outlet',
    'restaurant / outlet',
    'business name',
  ],
  businessPhone: [
    'business phone',
    'phone',
    'mobile',
    'contact',
    'public business phone',
    'phone number',
  ],
  country: ['country', 'country code', 'iso', 'nation'],
  businessEmail: ['business email', 'email', 'e-mail', 'public business email'],
  website: ['website', 'domain', 'url', 'listed website', 'web'],
  market: ['market', 'city', 'town', 'location'],
  state: ['state', 'province', 'region'],
  category: ['category', 'cuisine', 'type'],
  restaurantAddress: [
    'address',
    'restaurant address',
    'listed address',
    'street',
  ],
  sourceId: ['source id', 'sourceid', 'id', 'overture place id', 'external id'],
};

// ==========================================
// 2. NORMALIZATION & DEDUPLICATION HELPERS
// ==========================================

const autoDetectColumnMapping = (headers: string[]): ColumnMapping => {
  const mapping: ColumnMapping = {};
  const normalizedHeaders = headers.map((header) => ({
    original: header,
    clean: header.trim().toLowerCase(),
  }));

  for (const field of CRM_FIELD_OPTIONS) {
    const aliases = HEADER_ALIASES[field.key];
    const match = normalizedHeaders.find((h) => aliases.includes(h.clean));
    if (match) {
      mapping[field.key] = match.original;
    }
  }

  return mapping;
};

const normalizePhoneWithCountry = (
  rawPhone: string,
  rawCountry?: string,
  defaultCountry: CountryCode = 'IN',
): string | null => {
  const cleaned = String(rawPhone ?? '').trim();
  if (!cleaned) return null;

  const countryInput = String(rawCountry ?? '')
    .trim()
    .toUpperCase();
  const resolvedCountry: CountryCode =
    countryInput.length === 2
      ? (countryInput as CountryCode)
      : countryInput === 'INDIA'
        ? 'IN'
        : countryInput === 'USA' || countryInput === 'UNITED STATES'
          ? 'US'
          : defaultCountry;

  const parsed = parsePhoneNumberFromString(cleaned, resolvedCountry);
  if (!parsed || !parsed.isValid()) {
    return null;
  }

  return parsed.number; // Standard E.164 format e.g. +919876543210
};

const normalizeEmail = (
  rawEmail: string,
): { value: string; valid: boolean } => {
  const email = String(rawEmail ?? '')
    .trim()
    .toLowerCase();
  if (!email) {
    return { value: '', valid: true };
  }
  const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  return { value: email, valid: isValid };
};

const extractDomain = (rawWebsite: string): string => {
  const input = String(rawWebsite ?? '').trim().toLowerCase();
  if (!input) return '';

  try {
    const withProtocol = /^https?:\/\//i.test(input)
      ? input
      : `https://${input}`;
    const url = new URL(withProtocol);
    return url.hostname.replace(/^www\./, '').trim();
  } catch {
    return input
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0]
      .trim();
  }
};

const normalizeNameCityKey = (name: string, city: string): string => {
  const cleanName = name.trim().toLowerCase().replace(/\s+/g, ' ');
  const cleanCity = city.trim().toLowerCase().replace(/\s+/g, ' ');
  return cleanName && cleanCity ? `${cleanName}::${cleanCity}` : '';
};

const parseCsvFile = (
  file: File,
): Promise<{ headers: string[]; rows: Record<string, string>[] }> => {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      complete: (results) => {
        const headers = results.meta.fields ?? [];
        resolve({ headers, rows: results.data });
      },
      error: (error) => reject(error),
    });
  });
};

const evaluateRestaurantCsvRows = ({
  fileName,
  rows,
  mapping,
  existingRecords,
  defaultCountry = 'IN',
}: {
  fileName: string;
  rows: Record<string, string>[];
  mapping: ColumnMapping;
  existingRecords: WingerXRecord[];
  defaultCountry?: CountryCode;
}): ImportPreviewSummary => {
  const seenDomains = new Set<string>();
  const seenPhones = new Set<string>();
  const seenNameCities = new Set<string>();

  for (const record of existingRecords) {
    const existingName = String(record.name ?? '');
    const existingCity = String(record.market ?? '');
    const existingWebsite = String(record.website ?? '');
    const existingPhone = String(record.businessPhone ?? '');

    const domain = extractDomain(existingWebsite);
    if (domain) seenDomains.add(domain);

    const normalizedPhone = normalizePhoneWithCountry(
      existingPhone,
      undefined,
      defaultCountry,
    );
    if (normalizedPhone) seenPhones.add(normalizedPhone);

    const nameCity = normalizeNameCityKey(existingName, existingCity);
    if (nameCity) seenNameCities.add(nameCity);
  }

  const newRows: ValidatedRestaurantRow[] = [];
  const duplicateRows: ValidatedRestaurantRow[] = [];
  const invalidRows: ValidatedRestaurantRow[] = [];
  const importedAtIso = new Date().toISOString();

  rows.forEach((rawRow, index) => {
    const rowNumber = index + 2;
    const getVal = (key: RestaurantProspectFieldKey) => {
      const col = mapping[key];
      return col ? String(rawRow[col] ?? '').trim() : '';
    };

    const name = getVal('name');
    const rawPhone = getVal('businessPhone');
    const rawCountry = getVal('country');
    const rawEmail = getVal('businessEmail');
    const rawWebsite = getVal('website');
    const market = getVal('market');
    const state = getVal('state');
    const category = getVal('category');
    const restaurantAddress = getVal('restaurantAddress');
    const rawSourceId = getVal('sourceId');

    if (!name) {
      invalidRows.push({
        rowNumber,
        status: 'INVALID',
        reason: 'Missing restaurant name',
        rawRow,
      });
      return;
    }

    const normalizedPhone = normalizePhoneWithCountry(
      rawPhone,
      rawCountry,
      defaultCountry,
    );
    if (!normalizedPhone) {
      invalidRows.push({
        rowNumber,
        status: 'INVALID',
        reason: `Invalid or missing phone number (${rawPhone || 'empty'})`,
        rawRow,
      });
      return;
    }

    const emailCheck = normalizeEmail(rawEmail);
    if (!emailCheck.valid) {
      invalidRows.push({
        rowNumber,
        status: 'INVALID',
        reason: `Invalid email format (${rawEmail})`,
        rawRow,
      });
      return;
    }

    const domain = extractDomain(rawWebsite);
    const nameCityKey = normalizeNameCityKey(name, market);

    let duplicateReason = '';
    if (domain && seenDomains.has(domain)) {
      duplicateReason = `Duplicate domain (${domain})`;
    } else if (seenPhones.has(normalizedPhone)) {
      duplicateReason = `Duplicate phone (${normalizedPhone})`;
    } else if (nameCityKey && seenNameCities.has(nameCityKey)) {
      duplicateReason = `Duplicate name + city (${name} in ${market})`;
    }

    if (duplicateReason) {
      duplicateRows.push({
        rowNumber,
        status: 'DUPLICATE',
        reason: duplicateReason,
        rawRow,
      });
      return;
    }

    if (domain) seenDomains.add(domain);
    seenPhones.add(normalizedPhone);
    if (nameCityKey) seenNameCities.add(nameCityKey);

    const provenanceTag = `CSV Import (${fileName}) @ ${importedAtIso}`;
    const traceableSourceId =
      rawSourceId || `csv:${fileName}:row-${rowNumber}`;

    newRows.push({
      rowNumber,
      status: 'NEW',
      rawRow,
      payload: {
        name,
        sourceId: traceableSourceId,
        market,
        state,
        category,
        businessPhone: normalizedPhone,
        businessEmail: emailCheck.value,
        website: domain ? `https://${domain}` : rawWebsite,
        restaurantAddress,
        permissionNotes: provenanceTag,
        stage: 'NEW',
      },
    });
  });

  return {
    fileName,
    totalRows: rows.length,
    newRows,
    duplicateRows,
    invalidRows,
  };
};

const downloadErrorRowsCsv = (
  invalidRows: ValidatedRestaurantRow[],
  originalFileName: string,
) => {
  const exportData = invalidRows.map((item) => ({
    Row_Number: item.rowNumber,
    Error_Reason: item.reason ?? 'Invalid row',
    ...item.rawRow,
  }));

  const csvString = Papa.unparse(exportData);
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const baseName = originalFileName.replace(/\.csv$/i, '') || 'restaurants';

  link.href = url;
  link.setAttribute('download', `${baseName}_import_errors.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

// ==========================================
// 3. STYLED UI COMPONENTS
// ==========================================

const StyledPanel = styled.div`
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.light};
  border-radius: ${themeCssVariables.border.radius.md};
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
`;

const StyledHeaderRow = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: space-between;
`;

const StyledTitle = styled.h3`
  font-size: 15px;
  font-weight: 650;
  margin: 0;
`;

const StyledHint = styled.p`
  color: ${themeCssVariables.font.color.secondary};
  font-size: 12px;
  margin: 2px 0 0;
`;

const StyledMappingGrid = styled.div`
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
`;

const StyledFieldGroup = styled.label`
  color: ${themeCssVariables.font.color.secondary};
  display: flex;
  flex-direction: column;
  font-size: 11px;
  font-weight: 600;
  gap: 4px;
`;

const StyledSelect = styled.select`
  background: ${themeCssVariables.background.secondary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.primary};
  font-size: 12px;
  padding: 6px 8px;
`;

const StyledStatsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;

const StyledStatCard = styled.div<{ variant: 'new' | 'dup' | 'invalid' }>`
  background: ${themeCssVariables.background.secondary};
  border: 1px solid
    ${({ variant }) =>
      variant === 'new'
        ? '#2e7d32'
        : variant === 'dup'
          ? '#ed6c02'
          : '#d32f2f'};
  border-radius: ${themeCssVariables.border.radius.sm};
  min-width: 120px;
  padding: 10px 14px;
`;

const StyledStatCount = styled.div`
  font-size: 20px;
  font-weight: 700;
`;

const StyledStatLabel = styled.div`
  color: ${themeCssVariables.font.color.secondary};
  font-size: 11px;
  font-weight: 600;
`;

const StyledActionRow = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
`;

const StyledButton = styled.button`
  background: ${themeCssVariables.background.transparent.light};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.primary};
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  padding: 8px 14px;

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
`;

const StyledPrimaryButton = styled(StyledButton)`
  background: ${themeCssVariables.background.invertedPrimary};
  color: ${themeCssVariables.font.color.inverted};
`;

const StyledPreviewTable = styled.table`
  border-collapse: collapse;
  font-size: 12px;
  width: 100%;

  th,
  td {
    border-bottom: 1px solid ${themeCssVariables.border.color.light};
    padding: 6px 8px;
    text-align: left;
  }
`;

// ==========================================
// 4. MAIN REACT COMPONENT
// ==========================================

export const RestaurantCsvImportPanel = ({
  onImportComplete,
}: {
  onImportComplete?: () => void;
}) => {
  const { enqueueErrorSnackBar, enqueueSuccessSnackBar } = useSnackBar();
  const [fileName, setFileName] = useState('');
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvRows, setCsvRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [isImporting, setIsImporting] = useState(false);

  const existingProspects = useWingerXObjectRecords({
    candidate: RESTAURANT_PROSPECT_OBJECT,
    fields: EXISTING_PROSPECT_FIELDS,
    limit: 2000,
  });

  const objectNameSingular =
    existingProspects.matchedObjectMetadataItem?.nameSingular ??
    'restaurantProspect';

  const { createManyRecords } = useCreateManyRecords({
    objectNameSingular,
  });

  const preview = useMemo(() => {
    if (!csvRows.length || !fileName) return null;

    return evaluateRestaurantCsvRows({
      fileName,
      rows: csvRows,
      mapping,
      existingRecords: existingProspects.records,
      defaultCountry: 'IN',
    });
  }, [csvRows, existingProspects.records, fileName, mapping]);

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const parsed = await parseCsvFile(file);
      setFileName(file.name);
      setCsvHeaders(parsed.headers);
      setCsvRows(parsed.rows);
      setMapping(autoDetectColumnMapping(parsed.headers));
    } catch (error) {
      enqueueErrorSnackBar({
        message:
          error instanceof Error
            ? `CSV parse failed: ${error.message}`
            : 'Could not read CSV file',
      });
    }
  };

  const handleMappingChange = (
    fieldKey: RestaurantProspectFieldKey,
    headerValue: string,
  ) => {
    setMapping((prev) => ({
      ...prev,
      [fieldKey]: headerValue || undefined,
    }));
  };

  const handleConfirmImport = async () => {
    if (!preview || preview.newRows.length === 0) return;

    setIsImporting(true);
    try {
      const recordsToCreate = preview.newRows
        .map((row) => row.payload)
        .filter((payload): payload is NonNullable<typeof payload> =>
          Boolean(payload),
        );

      const BATCH_SIZE = 50;
      for (let i = 0; i < recordsToCreate.length; i += BATCH_SIZE) {
        const batch = recordsToCreate.slice(i, i + BATCH_SIZE);
        await createManyRecords({
          recordsToCreate: batch,
        });
      }

      enqueueSuccessSnackBar({
        message: `Imported ${recordsToCreate.length} new restaurants (${preview.duplicateRows.length} duplicates skipped).`,
      });

      await existingProspects.refetch?.();
      onImportComplete?.();
    } catch (error) {
      enqueueErrorSnackBar({
        message:
          error instanceof Error
            ? `Import failed: ${error.message}`
            : 'Failed to import restaurant prospects',
      });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <StyledPanel>
      <StyledHeaderRow>
        <div>
          <StyledTitle>Import Restaurant Prospects (CSV)</StyledTitle>
          <StyledHint>
            Normalizes phone + country &amp; email, deduplicates by domain / phone /
            name + city, and preserves source provenance.
          </StyledHint>
        </div>
        <input type="file" accept=".csv,text/csv" onChange={handleFileChange} />
      </StyledHeaderRow>

      {csvHeaders.length > 0 && (
        <>
          <div>
            <StyledHint style={{ fontWeight: 600, marginBottom: 8 }}>
              1. Map CSV Columns to RestaurantProspect Fields
            </StyledHint>
            <StyledMappingGrid>
              {CRM_FIELD_OPTIONS.map((field) => (
                <StyledFieldGroup key={field.key}>
                  <span>
                    {field.label} {field.required ? '*' : ''}
                  </span>
                  <StyledSelect
                    value={mapping[field.key] ?? ''}
                    onChange={(e) =>
                      handleMappingChange(field.key, e.target.value)
                    }
                  >
                    <option value="">-- Ignore / Not mapped --</option>
                    {csvHeaders.map((header) => (
                      <option key={header} value={header}>
                        {header}
                      </option>
                    ))}
                  </StyledSelect>
                </StyledFieldGroup>
              ))}
            </StyledMappingGrid>
          </div>

          {preview && (
            <>
              <div>
                <StyledHint style={{ fontWeight: 600, marginBottom: 8 }}>
                  2. Import Preview ({preview.totalRows} total rows in{' '}
                  {preview.fileName})
                </StyledHint>
                <StyledStatsRow>
                  <StyledStatCard variant="new">
                    <StyledStatCount>{preview.newRows.length}</StyledStatCount>
                    <StyledStatLabel>New (Ready to import)</StyledStatLabel>
                  </StyledStatCard>
                  <StyledStatCard variant="dup">
                    <StyledStatCount>
                      {preview.duplicateRows.length}
                    </StyledStatCount>
                    <StyledStatLabel>Duplicate (Skipped)</StyledStatLabel>
                  </StyledStatCard>
                  <StyledStatCard variant="invalid">
                    <StyledStatCount>
                      {preview.invalidRows.length}
                    </StyledStatCount>
                    <StyledStatLabel>Invalid (Errors)</StyledStatLabel>
                  </StyledStatCard>
                </StyledStatsRow>
              </div>

              {(preview.duplicateRows.length > 0 ||
                preview.invalidRows.length > 0) && (
                <StyledPreviewTable>
                  <thead>
                    <tr>
                      <th>Row #</th>
                      <th>Status</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...preview.invalidRows, ...preview.duplicateRows]
                      .slice(0, 8)
                      .map((row) => (
                        <tr key={`${row.status}-${row.rowNumber}`}>
                          <td>{row.rowNumber}</td>
                          <td>{row.status}</td>
                          <td>{row.reason}</td>
                        </tr>
                      ))}
                  </tbody>
                </StyledPreviewTable>
              )}

              <StyledActionRow>
                <StyledPrimaryButton
                  type="button"
                  disabled={isImporting || preview.newRows.length === 0}
                  onClick={handleConfirmImport}
                >
                  {isImporting
                    ? 'Importing...'
                    : `Import ${preview.newRows.length} New Restaurants`}
                </StyledPrimaryButton>

                {preview.invalidRows.length > 0 && (
                  <StyledButton
                    type="button"
                    onClick={() =>
                      downloadErrorRowsCsv(
                        preview.invalidRows,
                        preview.fileName,
                      )
                    }
                  >
                    Download Errors CSV ({preview.invalidRows.length})
                  </StyledButton>
                )}
              </StyledActionRow>
            </>
          )}
        </>
      )}
    </StyledPanel>
  );
};
