import React, { useCallback, useContext, useEffect, useState } from "react";
import { connect } from "react-redux";
import { IStore } from "../../store/store";
import css from "./AITextSettingsPanel.module.scss";
import { Button } from "@blueprintjs/core";
import {
  getCheckboxField,
  getPasswordField,
  getSelectField,
  getTextArea,
  getTextField,
} from "../../inputs/input-utils";
import { AppToaster } from "../../utils/components/app-toaster/AppToaster";
import { cloneDeep } from "lodash-es";
import { setAIEnabled } from "../../store/actions/actions";
import { TEXT } from "../../objects/text/text";
import { IntegrationContext } from "../../integration";
import { SectionHeader } from "../common/section-header/SectionHeader";

interface ITextAISettings {
  enabled: boolean;
  provider?: string;
  providerConfig?: {
    replicate?: {
      model?: string;
      key?: string;
    };
    anthropic?: {
      model?: string;
      key?: string;
    };
    openai?: {
      key?: string;
    };
    deepseek?: {
      key?: string;
    };
  };
  imageProviderConfig?: {
    replicate?: {
      model?: string;
      disableSafetyChecker?: boolean;
    };
  };
  /** @deprecated use providerConfig[provider].key instead */
  key?: string;
  promptFixGrammar?: string;
  promptShorten?: string;
  promptLonger?: string;
  promptInformal?: string;
  promptFormal?: string;
  promptCustom?: string;
}

const formDefaults = {
  enabled: false,
  provider: "",
  key: "",
  providerConfig: {
    replicate: {
      model: "meta/meta-llama-3-70b-instruct",
    },
  },
  promptFixGrammar: "Please fix the grammar in the following text.",
  promptShorten: "Please shorten the following text.",
  promptLonger:
    "Please review the following sentence and enhance it by expanding the text to be more detailed.",
  promptInformal: "Please rewrite following text in the informal/causal style.",
  promptFormal: "Please rewrite following text in the formal style.",
  promptCustom: "Please craft a catchy slogan for a marketing agency.",
} satisfies ITextAISettings;

const aiProviders = [
  { label: "Select AI provider...", value: "" },
  { label: "Replicate", value: "replicate" },
  { label: "Deep Seek", value: "deepseek" },
  { label: "Open AI", value: "openai" },
  { label: "Claude (Anthropic)", value: "anthropic" },
];

const claudeModels = [
  { label: "Select model...", value: "", description: "" },
  {
    label: "Claude Sonnet 5.5",
    value: "claude-sonnet-5-5",
    description: "Latest Sonnet — best balance of speed and quality",
  },
  {
    label: "Claude Sonnet 4.6",
    value: "claude-sonnet-4-6",
    description: "Previous Sonnet generation",
  },
  {
    label: "Claude Opus 5.5",
    value: "claude-opus-5-5",
    description: "Most capable model",
  },
  {
    label: "Claude Haiku 5.5",
    value: "claude-haiku-5-5",
    description: "Fastest, lowest cost",
  },
  {
    label: "Claude Haiku 4.5",
    value: "claude-haiku-4-5",
    description: "Previous Haiku generation",
  },
];

const imageModels = [
  { label: "Flux 1.1 Pro (default, safe)", value: "black-forest-labs/flux-1.1-pro" },
  { label: "Kling v4 Image — 8K, sharp text (Kwaivgi)", value: "kwaivgi/kling-v4-image" },
  { label: "Google Nano Banana 2 (no filter)", value: "google/nano-banana-2" },
  { label: "SDXL-LCM (no filter)", value: "lucataco/sdxl-lcm" },
  { label: "SDXL Lightning 4-step (no filter)", value: "bytedance/sdxl-lightning-4step" },
];

const replicateModels = [
  { label: "Select model...", value: "", description: "" },
  {
    label: "GPT-4o (OpenAI via Replicate)",
    value: "openai/gpt-4o",
    description: "High quality, messages format",
  },
  {
    label: "Llama 3 70B Instruct (Meta)",
    value: "meta/meta-llama-3-70b-instruct",
    description: "Open source, prompt format",
  },
  {
    label: "Llama 3 8B Instruct (Meta)",
    value: "meta/meta-llama-3-8b-instruct",
    description: "Faster, lower cost",
  },
  {
    label: "GLM-5.3 Flash (Z.AI)",
    value: "zai-org/glm-5.3-flash",
    description: "Best JSON output, constrained decoding",
  },
  {
    label: "DeepSeek 67B Base",
    value: "deepseek-ai/deepseek-67b-base:0f2469607b150ffd428298a6bb57874f3657ab04fc980f7b5aa8fdad7bd6b46b",
    description: "max_new_tokens: 4096",
  },
];

export type IAITextSettingsPanelMergedProps = typeof mapDispatchToProps &
  ReturnType<typeof mapStateToProps>;

const AITextSettingsPanel: React.FC<IAITextSettingsPanelMergedProps> = (
  props
) => {
  const { _setAIEnabled } = props;

  const globalContext = useContext(IntegrationContext);
  const { useSettingsHook } = globalContext;
  const { getSettings, patchSettings } = useSettingsHook();

  const [formData, setFormData] = useState<ITextAISettings>({
    ...formDefaults,
  });

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);

    getSettings()
      .then(function (response) {
        setLoading(false);
        setFormData({ ...formData, ...(response.textAISettings ?? {}) });
      })
      .catch(function (_error) {
        setLoading(false);
        AppToaster.show({
          intent: "danger",
          message: "Something went wrong. Change is not saved.",
        });
      });
  }, [setFormData]);

  const handleAIUpdate = useCallback(() => {
    const formDataToSend = cloneDeep(formData);

    setSaving(true);

    patchSettings({ textAISettings: formDataToSend as unknown as Record<string, unknown> })
      .then(function () {
        setSaving(false);

        _setAIEnabled([{ objectType: TEXT, enabled: formDataToSend.enabled }]);

        AppToaster.show({
          intent: "success",
          message: "AI data has been updated.",
        });
      })
      .catch(function () {
        setSaving(false);

        AppToaster.show({
          intent: "danger",
          message: "Something went wrong. Change is not saved.",
        });
      });
  }, [formData]);

  if (loading) {
    return <section>Loading...</section>;
  }

  return (
    <div className={css.aiSettingsPanel}>
      <section>
        <SectionHeader>
          Configuration
        </SectionHeader>
        <div className={css.panel}>
            <div className={css.group}>
              {getCheckboxField(
                "Enable AI assistant",
                formData.enabled,
                (value) => {
                  setFormData({ ...formData, enabled: value });
                }
              )}
              {formData.enabled && (
                <>
                  {getSelectField(
                    "AI provider",
                    formData?.provider,
                    aiProviders,
                    (value) => {
                      setFormData({ ...formData, provider: value });
                    }
                  )}

                  {formData.provider === "replicate" && (
                    <div className={css.group}>
                      {getSelectField(
                        "Replicate model",
                        formData?.providerConfig?.replicate?.model ?? "",
                        replicateModels.map((m) => ({ label: m.label, value: m.value })),
                        (value) => {
                          const newAiData = cloneDeep(formData);
                          newAiData.providerConfig = { ...newAiData.providerConfig, replicate: { ...newAiData.providerConfig?.replicate, model: value } };
                          setFormData(newAiData);
                        }
                      )}
                      {(() => {
                        const selected = replicateModels.find(
                          (m) => m.value === formData?.providerConfig?.replicate?.model
                        );
                        return selected?.description ? (
                          <div style={{ fontSize: "11px", opacity: 0.6, marginTop: "4px" }}>
                            {selected.description}
                          </div>
                        ) : null;
                      })()}
                      {getPasswordField(
                        "Replicate API Key",
                        formData?.providerConfig?.replicate?.key ?? "",
                        (value) => {
                          const newAiData = cloneDeep(formData);
                          newAiData.providerConfig = { ...newAiData.providerConfig, replicate: { ...newAiData.providerConfig?.replicate, key: value ?? "" } };
                          setFormData(newAiData);
                        },
                        "Your Replicate API key from replicate.com/account/api-tokens"
                      )}
                    </div>
                  )}

                  {formData.provider === "openai" && (
                    <div className={css.group}>
                      {getPasswordField(
                        "OpenAI API Key",
                        formData?.providerConfig?.openai?.key ?? "",
                        (value) => {
                          const newAiData = cloneDeep(formData);
                          newAiData.providerConfig = { ...newAiData.providerConfig, openai: { key: value ?? "" } };
                          setFormData(newAiData);
                        },
                        "Your OpenAI API key from platform.openai.com/api-keys"
                      )}
                    </div>
                  )}

                  {formData.provider === "deepseek" && (
                    <div className={css.group}>
                      {getPasswordField(
                        "DeepSeek API Key",
                        formData?.providerConfig?.deepseek?.key ?? "",
                        (value) => {
                          const newAiData = cloneDeep(formData);
                          newAiData.providerConfig = { ...newAiData.providerConfig, deepseek: { key: value ?? "" } };
                          setFormData(newAiData);
                        },
                        "Your DeepSeek API key from platform.deepseek.com"
                      )}
                    </div>
                  )}

                  {formData.provider === "anthropic" && (
                    <div className={css.group}>
                      {getSelectField(
                        "Claude model",
                        formData?.providerConfig?.anthropic?.model ?? "claude-sonnet-5-5",
                        claudeModels.map((m) => ({ label: m.label, value: m.value })),
                        (value) => {
                          const newAiData = cloneDeep(formData);
                          newAiData.providerConfig = { ...newAiData.providerConfig, anthropic: { ...newAiData.providerConfig?.anthropic, model: value } };
                          setFormData(newAiData);
                        }
                      )}
                      {(() => {
                        const selected = claudeModels.find(
                          (m) => m.value === (formData?.providerConfig?.anthropic?.model ?? "claude-sonnet-5-5")
                        );
                        return selected?.description ? (
                          <div style={{ fontSize: "11px", opacity: 0.6, marginTop: "4px" }}>
                            {selected.description}
                          </div>
                        ) : null;
                      })()}
                      {getPasswordField(
                        "Anthropic API Key",
                        formData?.providerConfig?.anthropic?.key ?? "",
                        (value) => {
                          const newAiData = cloneDeep(formData);
                          newAiData.providerConfig = { ...newAiData.providerConfig, anthropic: { ...newAiData.providerConfig?.anthropic, key: value ?? "" } };
                          setFormData(newAiData);
                        },
                        "Your Anthropic API key from console.anthropic.com/settings/keys"
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
            <div>
              <Button
                loading={saving}
                intent={"primary"}
                onClick={handleAIUpdate}
              >
                Update
              </Button>
            </div>
          </div>
      </section>

      {formData.enabled && (
        <section>
          <SectionHeader>
            Image generation
          </SectionHeader>
          <div className={css.panel}>
            <div className={css.group}>
              {getSelectField(
                "Image model",
                formData?.imageProviderConfig?.replicate?.model ?? "black-forest-labs/flux-1.1-pro",
                imageModels.map((m) => ({ label: m.label, value: m.value })),
                (value) => {
                  const newData = cloneDeep(formData);
                  const isNonFlux = !value.includes("flux");
                  newData.imageProviderConfig = {
                    replicate: { model: value, disableSafetyChecker: isNonFlux },
                  };
                  setFormData(newData);
                }
              )}
              <div style={{ fontSize: "11px", opacity: 0.6, marginTop: "4px" }}>
                Non-Flux models enable disable_safety_checker automatically.
              </div>
            </div>
            <div>
              <Button loading={saving} intent={"primary"} onClick={handleAIUpdate}>
                Update
              </Button>
            </div>
          </div>
        </section>
      )}

      {formData.enabled && (
        <section>
          <SectionHeader>
            Prompt templates
          </SectionHeader>
          <div className={css.panel}>
              <div style={{ marginBottom: "20px" }}>
                <label>
                  NOTE: During API execution the DAAP software modifies the
                  prompt template by appending instructions that direct the AI
                  to encapsulate its response within predefined delimiters. This
                  ensures DAAP can parse the AI-generated text and extract the
                  result from it.
                </label>
              </div>
              <div>
                {getTextArea(
                  "Fix grammar",
                  formData.promptFixGrammar,
                  (value) => {
                    setFormData({ ...formData, promptFixGrammar: value });
                  },
                  "Keep text as is just fix the grammar if exist"
                )}
              </div>
              <div>
                {getTextArea(
                  "Shorten",
                  formData.promptShorten,
                  (value) => {
                    setFormData({ ...formData, promptShorten: value });
                  },
                  "Rewrite text to get it shorter."
                )}
              </div>
              <div>
                {getTextArea(
                  "Longer",
                  formData.promptLonger,
                  (value) => {
                    setFormData({ ...formData, promptLonger: value });
                  },
                  "Rewrite text to get it longer."
                )}
              </div>
              <div>
                {getTextArea(
                  "Informal",
                  formData.promptInformal,
                  (value) => {
                    setFormData({ ...formData, promptInformal: value });
                  },
                  "Rewrite text in informal style."
                )}
              </div>
              <div>
                {getTextArea(
                  "Formal",
                  formData.promptFormal,
                  (value) => {
                    setFormData({ ...formData, promptFormal: value });
                  },
                  "Rewrite text in formal style."
                )}
              </div>
              <div>
                <Button
                  loading={saving}
                  intent={"primary"}
                  onClick={handleAIUpdate}
                >
                  Update
                </Button>
              </div>
            </div>
        </section>
      )}
    </div>
  );
};

const mapStateToProps = (_state: IStore) => ({});

const mapDispatchToProps = {
  _setAIEnabled: (
    payload: {
      objectType: string;
      enabled: boolean;
    }[]
  ) => setAIEnabled(payload),
};

export default connect(
  mapStateToProps,
  mapDispatchToProps
)(AITextSettingsPanel);
