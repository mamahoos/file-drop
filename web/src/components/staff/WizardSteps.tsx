type WizardStepsProps = {
  steps: readonly string[];
  current: number;
};

export function WizardSteps({ steps, current }: WizardStepsProps) {
  return (
    <ol className="wizard-steps" aria-label="Steps">
      {steps.map((step, index) => (
        <li
          key={step}
          className={index === current ? "on" : undefined}
          aria-current={index === current ? "step" : undefined}
        >
          {step}
        </li>
      ))}
    </ol>
  );
}
