import {
    booleanAttribute,
    computed,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    model,
    untracked
} from "@angular/core";
import {
    createMetadataKey,
    FORM_FIELD,
    FormValueControl,
    metadata,
    SchemaPath,
    validate
} from "@angular/forms/signals";
import { MAT_INPUT_VALUE_ACCESSOR } from "@angular/material/input";
import { Decimal } from "decimal.js";

type DecimalLike = number | Decimal;
type DecimalPath = SchemaPath<Decimal | null, any>;

const DECIMAL_MAX_INTEGER_DIGITS = createMetadataKey<number>();
const DECIMAL_MAX_PLACES = createMetadataKey<number>();

function toDecimal(v: DecimalLike | null | undefined): Decimal | null {
    return v === null || v === undefined ? null : new Decimal(v);
}

export function decimalMin(path: DecimalPath, min: DecimalLike) {
    validate(path, ({ value }) => {
        const v = value();
        const m = toDecimal(min);
        if (v === null || m === null || v.greaterThanOrEqualTo(m)) return null;
        return {
            kind: 'decimalMin',
            min: m,
            actual: v,
            minString: m.toString(),
            actualString: v.toString(),
            message: `Must be ≥ ${m.toString()}`,
        };
    });
}

export function decimalMax(path: DecimalPath, max: DecimalLike) {
    validate(path, ({ value }) => {
        const v = value();
        const m = toDecimal(max);
        if (v === null || m === null || v.lessThanOrEqualTo(m)) return null;
        return {
            kind: 'decimalMax',
            max: m,
            actual: v,
            maxString: m.toString(),
            actualString: v.toString(),
            message: `Must be ≤ ${m.toString()}`,
        };
    });
}

export function decimalGreaterThan(path: DecimalPath, bound: DecimalLike) {
    validate(path, ({ value }) => {
        const v = value();
        const b = toDecimal(bound);
        if (v === null || b === null || v.greaterThan(b)) return null;
        return {
            kind: 'decimalGreaterThan',
            greaterThan: b,
            actual: v,
            greaterThanString: b.toString(),
            actualString: v.toString(),
            message: `Must be > ${b.toString()}`,
        };
    });
}

export function decimalLessThan(path: DecimalPath, bound: DecimalLike) {
    validate(path, ({ value }) => {
        const v = value();
        const b = toDecimal(bound);
        if (v === null || b === null || v.lessThan(b)) return null;
        return {
            kind: 'decimalLessThan',
            lessThan: b,
            actual: v,
            lessThanString: b.toString(),
            actualString: v.toString(),
            message: `Must be < ${b.toString()}`,
        };
    });
}

export interface DecimalDigits {
    integerLimit?: number;
    decimalLimit?: number;
}


export function decimalDigits(
    path: DecimalPath,
    limits: DecimalDigits,
): void;
export function decimalDigits(
    path: DecimalPath,
    integerLimit: number | null | undefined,
    decimalLimit?: number | null,
): void;
export function decimalDigits(
    path: DecimalPath,
    limitsOrInt: DecimalDigits | number | null | undefined,
    maybeDecimal?: number | null,
): void {
    const { integerLimit, decimalLimit } = normalizeLimits(limitsOrInt, maybeDecimal);

    if (integerLimit !== undefined) {
        metadata(path, DECIMAL_MAX_INTEGER_DIGITS, () => integerLimit);
    }
    if (decimalLimit !== undefined) {
        metadata(path, DECIMAL_MAX_PLACES, () => decimalLimit);
    }

    if (integerLimit === undefined && decimalLimit === undefined) {
        return;
    }

    validate(path, ({ value }) => {
        const v = value();
        if (v === null) return null;

        if (decimalLimit !== undefined) {
            const actual = v.decimalPlaces();
            if (actual > decimalLimit) {
                return {
                    kind: 'decimalMaxPlaces',
                    maxPlaces: decimalLimit,
                    actualPlaces: actual,
                    actualString: v.toString(),
                    message: `At most ${decimalLimit} decimal place${decimalLimit === 1 ? '' : 's'}`,
                };
            }
        }

        if (integerLimit !== undefined) {
            const intPart = v.abs().floor().toFixed(0);
            const actual = intPart === '0' ? 0 : intPart.length;
            if (actual > integerLimit) {
                return {
                    kind: 'decimalMaxIntegerDigits',
                    maxDigits: integerLimit,
                    actualDigits: actual,
                    actualString: v.toString(),
                    message: `At most ${integerLimit} digit${integerLimit === 1 ? '' : 's'} before the decimal point`,
                };
            }
        }

        return null;
    });
}

function normalizeLimits(
    limitsOrInt: DecimalDigits | number | null | undefined,
    maybeDecimal: number | null | undefined,
): { integerLimit: number | undefined; decimalLimit: number | undefined } {
    if (typeof limitsOrInt === 'object' && limitsOrInt !== null) {
        return {
            integerLimit: limitsOrInt.integerLimit,
            decimalLimit: limitsOrInt.decimalLimit,
        };
    }
    return {
        integerLimit: limitsOrInt ?? undefined,
        decimalLimit: maybeDecimal ?? undefined,
    };
}

function sameNumber(a: Decimal | null, b: Decimal | null): boolean {
    if (a && b) return a.eq(b);
    return a === b;
}

@Directive({
    selector: 'input[decimalField]',
    providers: [
        // Let matInput reach through us for value reads/writes (floating label, etc.).
        { provide: MAT_INPUT_VALUE_ACCESSOR, useExisting: DecimalField },
    ],
    host: {
        '(input)': 'onInput($any($event.target).value)',
        '(blur)': 'onBlur()',
    },
    exportAs: 'decimalField',
})
export class DecimalField implements FormValueControl<Decimal | null> {
    private readonly elementRef: ElementRef<HTMLInputElement> = inject(ElementRef);
    private readonly fieldState = inject(FORM_FIELD, { optional: true });

    readonly value = model<Decimal | null>(null);
    readonly disabled = model<boolean>(false);
    readonly readonly = model<boolean>(false);
    readonly touched = model<boolean>(false);

    readonly nullAsZero = input(false, { transform: booleanAttribute });
    readonly integerLimit = input(-1);
    readonly decimalLimit = input(-1);

    private readonly effectiveIntegerLimit = computed(() => {
        const explicit = this.integerLimit();
        if (explicit !== -1) return explicit;
        const fromSchema = this.fieldState?.state().metadata(DECIMAL_MAX_INTEGER_DIGITS);
        return fromSchema?.() ?? -1;
    });

    private readonly effectiveDecimalLimit = computed(() => {
        const explicit = this.decimalLimit();
        if (explicit !== -1) return explicit;
        const fromSchema = this.fieldState?.state().metadata(DECIMAL_MAX_PLACES);
        return fromSchema?.() ?? -1;
    });

    private currentValue: Decimal | null = null;

    constructor() {
        effect(() => {
            const next = this.value();
            const changed = !sameNumber(next, this.currentValue);
            this.currentValue = next;
            if (changed) {
                const formatted = this.formatValue(next);
                if (this.elementRef.nativeElement.value !== formatted) {
                    this.elementRef.nativeElement.value = formatted;
                }
            }
        });

        effect(() => {
            if (this.nullAsZero() && this.currentValue === null) {
                this.writeProgrammatically(new Decimal(0));
            }
        });

        effect(() => {
            this.elementRef.nativeElement.disabled = this.disabled();
        });
        effect(() => {
            this.elementRef.nativeElement.readOnly = this.readonly();
        });
    }

    get valueAccessorValue(): string {
        return this.elementRef.nativeElement.value;
    }
    set valueAccessorValue(v: string) {
        this.onInput(v ?? '');
    }

    onInput(raw: string) {
        const [parsed, display] = this.parseUserInput(raw);

        if (raw !== display) {
            this.elementRef.nativeElement.value = display;
        }

        if (!sameNumber(parsed, this.currentValue)) {
            this.currentValue = parsed;
            this.value.set(parsed);
        }
    }

    onBlur() {
        if (this.currentValue) {
            this.elementRef.nativeElement.value = this.formatValue(this.currentValue);
        }
        this.touched.set(true);
    }

    private writeProgrammatically(next: Decimal | null) {
        if (sameNumber(next, this.currentValue)) {
            return;
        }
        this.currentValue = next;
        this.elementRef.nativeElement.value = this.formatValue(next);
        this.value.set(next);
    }

    private formatValue(value: Decimal | null): string {
        if (!value) {
            return "";
        }
        const decimalLimit = this.effectiveDecimalLimit();
        return value.toNumber().toLocaleString('fr', {
            maximumFractionDigits: decimalLimit > -1 ? decimalLimit : Decimal.precision,
        });
    }

    private generateParsedValue(
        decimalValue: string,
        displayValue: string,
    ): [Decimal | null, string] {
        if (!decimalValue || decimalValue === '-') {
            return [untracked(this.nullAsZero) ? new Decimal(0) : null, displayValue];
        } else if (decimalValue === '.') {
            decimalValue = '0';
            displayValue = '0' + displayValue;
        } else if (decimalValue === '-.') {
            decimalValue = '-0';
            displayValue = '-0.';
        }
        return [new Decimal(decimalValue), displayValue];
    }

    private parseUserInput(input: string): [Decimal | null, string] {
        input = input.replace(/\s/g, '');
        if (!input) {
            return [untracked(this.nullAsZero) ? new Decimal(0) : null, ''];
        }

        let decimalValue = '';
        let newValue = '';
        let startingIndex = 0;

        if (input.startsWith('-')) {
            newValue = '-';
            decimalValue = '-';
            startingIndex = 1;
        }

        let decimalLocation: number | null = null;
        let detectedDecimalSeparator: string | null = null;

        // First find decimal separator.
        // We start from the back.

        for (let i = input.length - 1; i >= 0; --i) {
            // Unmark decimal separator as decimal separator if it showed up multiple times.
            if (detectedDecimalSeparator) {
                if (input[i] === detectedDecimalSeparator) {
                    detectedDecimalSeparator = null;
                    decimalLocation = null;
                    break;
                }
            } else if (input[i] === '.' || input[i] === ',') {
                detectedDecimalSeparator = input[i];
                decimalLocation = i;
            }
        }

        const integerEnd = decimalLocation === null ? input.length : decimalLocation;
        const integerLimit = untracked(this.effectiveIntegerLimit);

        // We validate the integer part first.
        for (let i = startingIndex; i < integerEnd; ++i) {
            if (integerLimit > 0 && i - startingIndex === integerLimit) {
                return this.generateParsedValue(decimalValue, newValue);
            }
            switch (input[i]) {
                case '0': case '1': case '2': case '3': case '4':
                case '5': case '6': case '7': case '8': case '9':
                    newValue += input[i];
                    decimalValue += input[i];
                    break;
                case ',': case '.': case '_':
                    break;
                default:
                    return this.generateParsedValue(decimalValue, newValue);
            }
        }

        const decimalLimit = untracked(this.effectiveDecimalLimit);
        if (decimalLocation === null || decimalLimit === 0) {
            return this.generateParsedValue(decimalValue, newValue);
        }

        newValue += detectedDecimalSeparator;
        decimalValue += '.';

        for (let i = decimalLocation + 1; i < input.length; ++i) {
            if (decimalLimit > 0 && i - decimalLocation - 1 === decimalLimit) {
                return [new Decimal(decimalValue), newValue];
            }
            switch (input[i]) {
                case '0': case '1': case '2': case '3': case '4':
                case '5': case '6': case '7': case '8': case '9':
                    newValue += input[i];
                    decimalValue += input[i];
                    break;
                case '_':
                    break;
                default:
                    return this.generateParsedValue(decimalValue, newValue);
            }
        }

        return this.generateParsedValue(decimalValue, newValue);
    }
}
