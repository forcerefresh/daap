import React from "react";
import { Button, ButtonGroup, FormGroup } from "@blueprintjs/core";
import {
  IButtonGroupInput,
  IUpdateInput,
} from "webslider-sdk/lib/inputs/i-inputs";
import css from "./button-group-input.module.scss";

export const ButtonGroupInputForm: React.FC<
  IButtonGroupInput & IUpdateInput
> = (props) => {
  const { value, options, onChange, displayName, helperText } = props;

  return (
    <FormGroup
      label={displayName}
      helperText={!!helperText && helperText}
      inline
      className={css.main}
    >
      <ButtonGroup style={{ flexWrap: "wrap" }}>
        {options.map((el, idx) => (
          <Button
            key={`option-${el.value}`}
            active={options[idx].value === value}
            onClick={() => onChange(options[idx].value)}
          >
            {el.label}
          </Button>
        ))}
      </ButtonGroup>
    </FormGroup>
  );
};
