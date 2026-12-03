import { styled } from '@linaria/react';
import { t } from '@lingui/core/macro';
import { useEffect, useState } from 'react';
import { SettingsPath } from 'twenty-shared/types';
import { getSettingsPath } from 'twenty-shared/utils';
import { IconPlug } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';
import { Section } from 'twenty-ui/primitives/layout';
import { H2Title } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme-constants';

import { SettingsPageContainer } from '@/settings/components/SettingsPageContainer';
import { SettingsPageLayout } from '@/settings/components/layout/SettingsPageLayout';
import { REACT_APP_SERVER_BASE_URL } from '~/config';

type AiServiceStatus = 'checking' | 'ready' | 'unavailable' | 'error';

const StyledServiceCard = styled.div`
  background: ${themeCssVariables.background.secondary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: 12px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
`;

const StyledServiceHeader = styled.div`
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;

const StyledServiceIcon = styled.span`
  align-items: center;
  background: ${themeCssVariables.background.tertiary};
  border-radius: 8px;
  display: inline-flex;
  flex: 0 0 36px;
  height: 36px;
  justify-content: center;
`;

const StyledStatusBadge = styled.span`
  align-items: center;
  background: ${themeCssVariables.background.tertiary};
  border-radius: 999px;
  display: inline-flex;
  gap: 7px;
  margin-inline-start: auto;
  padding: 5px 10px;

  &::before {
    background: #b88622;
    border-radius: 50%;
    content: '';
    flex: 0 0 7px;
    height: 7px;
  }

  &[data-status='ready']::before {
    background: #2e9b67;
  }

  &[data-status='unavailable']::before,
  &[data-status='error']::before {
    background: #dc6464;
  }
`;

const StyledServiceFooter = styled.div`
  align-items: center;
  border-top: 1px solid ${themeCssVariables.border.color.medium};
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  justify-content: space-between;
  padding-top: 14px;
`;

const StyledStatusMessage = styled.p`
  color: ${themeCssVariables.font.color.secondary};
  margin: 0;
`;

export const SettingsIntegrations = () => {
  const [status, setStatus] = useState<AiServiceStatus>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const checkHealth = async () => {
      try {
        const response = await fetch(
          `${REACT_APP_SERVER_BASE_URL}/internal/ai/health`,
          {
            credentials: 'include',
            cache: 'no-store',
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          throw new Error('AI health check failed');
        }

        const result: { status?: unknown } | null = await response.json();

        if (!controller.signal.aborted) {
          const responseStatus = result?.status;
          setStatus(
            responseStatus === 'ready' || responseStatus === 'unavailable'
              ? responseStatus
              : 'error',
          );
        }
      } catch {
        if (!controller.signal.aborted) {
          setStatus('error');
        }
      }
    };

    void checkHealth();

    return () => controller.abort();
  }, [attempt]);

  const retry = () => {
    setStatus('checking');
    setAttempt((previousAttempt) => previousAttempt + 1);
  };

  const statusLabel = {
    checking: t`Checking...`,
    ready: t`Ready`,
    unavailable: t`Unavailable`,
    error: t`Unavailable`,
  }[status];

  const statusMessage = {
    checking: t`Checking the AI service connection.`,
    ready: t`The CRM is connected to the AI service.`,
    unavailable: t`The AI service is unavailable. Try again in a moment.`,
    error: t`Could not check the AI service. Please try again.`,
  }[status];

  return (
    <SettingsPageLayout
      title={t`Integrations`}
      links={[
        { children: t`Workspace`, href: getSettingsPath(SettingsPath.General) },
        { children: t`Integrations` },
      ]}
    >
      <SettingsPageContainer>
        <Section>
          <StyledServiceCard>
            <StyledServiceHeader>
              <StyledServiceIcon aria-hidden="true">
                <IconPlug size={18} />
              </StyledServiceIcon>
              <H2Title title={t`AI service`} />
              <StyledStatusBadge data-status={status} role="status">
                {statusLabel}
              </StyledStatusBadge>
            </StyledServiceHeader>
            <StyledServiceFooter>
              <StyledStatusMessage>{statusMessage}</StyledStatusMessage>
              <Button
                title={t`Retry`}
                onClick={retry}
                disabled={status === 'checking'}
                size="small"
              />
            </StyledServiceFooter>
          </StyledServiceCard>
        </Section>
      </SettingsPageContainer>
    </SettingsPageLayout>
  );
};
