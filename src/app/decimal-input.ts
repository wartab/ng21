import {
    booleanAttribute,
    Directive,
    effect,
    ElementRef,
    forwardRef,
    input,
    linkedSignal,
    untracked
} from "@angular/core";
import {
    AbstractControl,
    ControlValueAccessor,
    NG_VALIDATORS,
    NG_VALUE_ACCESSOR,
    ValidationErrors,
    Validator,
    Validators
} from "@angular/forms";
import { MAT_INPUT_VALUE_ACCESSOR } from "@angular/material/input";
import { Decimal } from "decimal.js";

type DecimalLike = number | Decimal;

function noOp() {
}

function sameNumber(a: Decimal | null, b: Decimal | null) {
    if (a && b) {
        return a.eq(b);
    }

    return a === b;
}

let idx = 0;

@Directive({
    selector: "input[decimalInput]",
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DecimalInput), multi: true },
        { provide: NG_VALIDATORS, useExisting: forwardRef(() => DecimalInput), multi: true },
        { provide: MAT_INPUT_VALUE_ACCESSOR, useExisting: DecimalInput }
    ],
    host: {
        "(input)": "onInput($any($event.target).value)",
        "(blur)": "onBlur()"
    },
    exportAs: "decimalInput"
})
export class DecimalInput implements ControlValueAccessor, Validator {
    private uniqueName = `decimal-input-${idx++}`;

    private value: Decimal | null = null;
    private lastValueValid = false;

    public min = input<DecimalLike | null>(null);
    public max = input<DecimalLike | null>(null);
    public greaterThan = input<DecimalLike | null>(null);

    public nullAsZero = input(false, { transform: booleanAttribute });

    private internalMin = linkedSignal<
        DecimalLike | null,
        { old: Decimal | null; new: Decimal | null }
    >({
        source: this.min,
        computation: (source, previous) => {
            const newPrevious = previous?.value?.new ?? null;
            const sourceValue = source === null || source === undefined ? null : new Decimal(source);

            return {
                old: newPrevious,
                new: sourceValue
            };
        }
    });

    private internalMax = linkedSignal<
        DecimalLike | null,
        { old: Decimal | null; new: Decimal | null }
    >({
        source: this.max,
        computation: (source, previous) => {
            const newPrevious = previous?.value?.new ?? null;
            const sourceValue = source === null || source === undefined ? null : new Decimal(source);

            return {
                old: newPrevious,
                new: sourceValue
            };
        }
    });

    private internalGreaterThan = linkedSignal<
        DecimalLike | null,
        { old: Decimal | null; new: Decimal | null }
    >({
        source: this.greaterThan,
        computation: (source, previous) => {
            const newPrevious = previous?.value?.new ?? null;
            const sourceValue = source === null || source === undefined ? null : new Decimal(source);

            return {
                old: newPrevious,
                new: sourceValue
            };
        }
    });

    public integerLimit = input(-1);
    public decimalLimit = input(-1);

    private onChangeCallback: (value: any) => void = noOp;
    private onTouchedCallback = noOp;
    private validatorOnChangeCallback = noOp;

    public constructor(
        private elementRef: ElementRef<HTMLInputElement>
    ) {
        effect(() => {
            const min = this.internalMin();

            if (!sameNumber(min.old, min.new)) {
                this.validatorOnChangeCallback();
            }
        });

        effect(() => {
            const max = this.internalMax();

            if (!sameNumber(max.old, max.new)) {
                this.validatorOnChangeCallback();
            }
        });

        effect(() => {
            const greaterThan = this.internalGreaterThan();

            if (!sameNumber(greaterThan.old, greaterThan.new)) {
                this.validatorOnChangeCallback();
            }
        });

        effect(() => {
            const nullAsZero = this.nullAsZero();

            if (nullAsZero && this.value === null) {
                this.assignValueProgrammatically(new Decimal(0));
                this.lastValueValid = true;
            }
        });
    }

    public onInput(value: string) {
        console.log(this.uniqueName + "(onInput): ", value);


        const lastValueWasValid = this.lastValueValid;
        const parsedInput = this.parseUserInput(value);

        const newValue = parsedInput[0];

        this.lastValueValid = newValue !== null;

        if (value !== parsedInput[1]) {
            // Prevents user from typing garbage.
            this.elementRef.nativeElement.value = parsedInput[1];
        }

        const hasChanged = !sameNumber(newValue, this.value ?? null);

        if (newValue === null || hasChanged) {
            this.onChangeCallback(newValue);
        } else {
            if (value && !this.value) {
                this.onChangeCallback(newValue);
            }

            if (lastValueWasValid !== this.lastValueValid) {
                this.validatorOnChangeCallback();
            }
        }

        if (hasChanged) {
            this.assignValue(newValue);
        }
    }

    public onBlur() {
        if (this.value) {
            this.elementRef.nativeElement.value = this.formatValue(this.value);
        }

        this.onTouchedCallback();
    }

    private generateParsedValue(
        decimalValue: string,
        displayValue: string
    ): [Decimal | null, string] {
        if (!decimalValue || decimalValue === "-") {
            return [untracked(this.nullAsZero) ? new Decimal(0) : null, displayValue];
        } else if (decimalValue === ".") {
            decimalValue = "0";
            displayValue = "0" + displayValue;
        } else if (decimalValue === "-.") {
            decimalValue = "-0";
            displayValue = "-0.";
        }

        return [new Decimal(decimalValue), displayValue];
    }

    public registerOnChange(fn: (value: any) => void): void {
        this.onChangeCallback = fn;
    }

    public registerOnTouched(fn: () => void): void {
        this.onTouchedCallback = fn;
    }

    public registerOnValidatorChange(fn: () => void) {
        this.validatorOnChangeCallback = fn;
    }

    public writeValue(value: Decimal): void {
        console.log(this.uniqueName + "(writeValue): ", value);
        this.assignValueProgrammatically(value);
    }

    private formatValue(value: Decimal | null): string {
        if (!value) {
            return "";
        }

        const decimalLimit = untracked(this.decimalLimit);

        return value.toNumber().toLocaleString("fr", {
            maximumFractionDigits: decimalLimit > -1 ? decimalLimit : Decimal.precision
        });
    }

    private assignValue(value: Decimal | null) {
        this.value = value;
    }

    private assignValueProgrammatically(value: Decimal | null) {
        const oldValue = this.value;
        this.assignValue(value);

        if (oldValue && value && oldValue.eq(value)) {
            return;
        }

        this.elementRef.nativeElement.value = this.formatValue(value);
    }

    private parseUserInput(input: string): [Decimal | null, string] {
        input = input.trim().replace(/\s/g, " ");

        if (!input) {
            return [untracked(this.nullAsZero) ? new Decimal(0) : null, ""];
        }

        let decimalValue = "";
        let newValue = "";

        let startingIndex = 0;

        if (input.startsWith("-")) {
            newValue = "-";
            decimalValue = "-";
            startingIndex = 1;
        }

        let decimalLocation: number | null = null;
        let detectedDecimalSeparator: string | null = null;

        for (let i = input.length - 1; i >= 0; --i) {
            if (detectedDecimalSeparator) {
                if (input[i] === detectedDecimalSeparator) {
                    detectedDecimalSeparator = null;
                    decimalLocation = null;
                    break;
                }
            } else {
                if (input[i] === "." || input[i] === ",") {
                    detectedDecimalSeparator = input[i];
                    decimalLocation = i;
                }
            }
        }

        const integerEnd = decimalLocation === null ? input.length : decimalLocation;

        const integerLimit = untracked(this.integerLimit);
        let ignoredChars = 0;
        let encounteredNonZero = false;

        for (let i = startingIndex; i < integerEnd; ++i) {
            if (integerLimit > 0 && i - startingIndex - ignoredChars === integerLimit) {
                return this.generateParsedValue(decimalValue, newValue);
            }

            switch (input[i]) {
                case "0":
                    if (!encounteredNonZero) {
                        ++ignoredChars;
                    }
                    newValue += input[i];
                    decimalValue += input[i];
                    break;
                case "1":
                case "2":
                case "3":
                case "4":
                case "5":
                case "6":
                case "7":
                case "8":
                case "9":
                    encounteredNonZero = true;
                    newValue += input[i];
                    decimalValue += input[i];
                    break;
                case " ":
                case ",":
                case ".":
                case "_":
                    ++ignoredChars;
                    break;
                default:
                    return this.generateParsedValue(decimalValue, newValue);
            }
        }

        const decimalLimit = untracked(this.decimalLimit);

        if (decimalLocation === null || decimalLimit === 0) {
            return this.generateParsedValue(decimalValue, newValue);
        }

        newValue += detectedDecimalSeparator;
        decimalValue += ".";

        for (let i = decimalLocation + 1; i < input.length; ++i) {
            if (decimalLimit > 0 && i - decimalLocation - 1 === decimalLimit) {
                return [new Decimal(decimalValue), newValue];
            }

            switch (input[i]) {
                case "0":
                case "1":
                case "2":
                case "3":
                case "4":
                case "5":
                case "6":
                case "7":
                case "8":
                case "9":
                    newValue += input[i];
                    decimalValue += input[i];
                    break;
                case " ":
                case "_":
                    break;
                default:
                    return this.generateParsedValue(decimalValue, newValue);
            }
        }

        return this.generateParsedValue(decimalValue, newValue);
    }

    public validate(control: AbstractControl): ValidationErrors | null {
        const validator = Validators.compose([
            (control: AbstractControl) => {
                if (control.value === null || control.value === undefined) {
                    return null;
                }

                const value = control.value as Decimal;
                const min = untracked(this.internalMin);

                if (min.new === null || value.greaterThanOrEqualTo(min.new)) {
                    return null;
                }

                return {
                    decimalInputMin: {
                        min: min.new,
                        actual: value,
                        minString: min.new.toString(),
                        actualString: value.toString()
                    }
                };
            },
            (control: AbstractControl) => {
                if (control.value === null || control.value === undefined) {
                    return null;
                }

                const value = control.value as Decimal;
                const max = untracked(this.internalMax);

                if (max.new === null || value.lessThanOrEqualTo(max.new)) {
                    return null;
                }

                return {
                    decimalInputMax: {
                        max: max.new,
                        actual: value,
                        maxString: max.new.toString(),
                        actualString: value.toString()
                    }
                };
            },
            (control: AbstractControl) => {
                if (control.value === null || control.value === undefined) {
                    return null;
                }

                const value = control.value as Decimal;
                const greaterThan = untracked(this.internalGreaterThan);

                if (greaterThan.new === null || value.greaterThan(greaterThan.new)) {
                    return null;
                }

                return {
                    decimalInputGreaterThan: {
                        greaterThan: greaterThan.new,
                        actual: value,
                        greaterThanString: greaterThan.new.toString(),
                        actualString: value.toString()
                    }
                };
            }
        ]);

        return validator?.(control) ?? null;
    }
}
