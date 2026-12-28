import { useState } from "react";
import { Page } from "../../components/layout/Page";
import { useNavigation } from "../../components/navigation/navigation";
import { Tabs, tabPanelProps } from "../../components/ui/Tabs";
import { useMessages } from "../../i18n";
import { AiServicesPanel } from "../ai-providers/AiServicesPanel";
import { DevicePanel } from "../device-intelligence/DevicePanel";
import { GeneralSettings } from "./GeneralSettings";

const tabIds = ["general", "ai", "device"] as const;
type TabId = (typeof tabIds)[number];

export function SettingsPage() {
  const page = useMessages().pages.settings;
  const { location } = useNavigation();
  // Other pages link straight to a tab, e.g. "Set up AI services".
  const [tab, setTab] = useState<TabId>(
    tabIds.find((id) => id === location.section) ?? "general",
  );

  return (
    <Page title={page.title} description={page.description}>
      <Tabs
        idPrefix="settings"
        label={page.tabsLabel}
        tabs={tabIds.map((id) => ({ id, label: page.tabs[id] }))}
        current={tab}
        onChange={setTab}
      />
      <div {...tabPanelProps("settings", tab)}>
        {tab === "general" && <GeneralSettings />}
        {tab === "ai" && <AiServicesPanel />}
        {tab === "device" && <DevicePanel />}
      </div>
    </Page>
  );
}
