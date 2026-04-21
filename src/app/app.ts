import { JsonPipe } from "@angular/common";
import { ChangeDetectionStrategy, Component, effect, resource, Signal, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import {
    disabled,
    email,
    form,
    FormField,
    FormRoot,
    maxLength,
    minLength,
    required,
    validate,
    validateAsync
} from "@angular/forms/signals";
import { Decimal } from "decimal.js";
import { DecimalInput } from "./decimal-input";
import { decimalDigits, DecimalField } from "./signal-decimal-input";

type PaymentStatus = "paid" | "not-paid";

interface RegistrationData {
    email: string;
    password: string;
    confirmPassword: string;
    acceptedTos: boolean;
    money: Decimal;
}

@Component({
    selector: "app-root",
    imports: [FormsModule, FormField, JsonPipe, FormRoot, DecimalField, DecimalInput],
    templateUrl: "./app.html",
    styleUrl: "./app.scss",
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class App {
    protected readonly paymentStatus = signal<PaymentStatus>("not-paid");

    protected readonly registrationData = signal<RegistrationData>({
        email: "",
        password: "",
        confirmPassword: "",
        acceptedTos: false,
        money: new Decimal(0),
    });

    // protected readonly registrationForm = form(this.registrationData);
    // protected readonly registrationForm = form(this.registrationData, schema => {
    //     debounce(schema.email, 350);
    // });
    protected readonly registrationForm = form(this.registrationData, schema => {
        required(schema.email, {message: "Email is required"});
        email(schema.email);
        required(schema.password, {message: "Password is required"});
        minLength(schema.password, 4);
        maxLength(schema.password, 10);
        required(schema.confirmPassword);
        required(schema.acceptedTos);
        disabled(
            schema.confirmPassword,
            ({ stateOf }) => stateOf(schema.password).invalid() ? "The password must be valid" : false
        );
        validate(schema.confirmPassword, ({ value, valueOf }) => {
            if (value() !== valueOf(schema.password)) {
                return {
                    kind: "passwords-mismatch",
                    message: "Passwords do not match",
                };
            }

            return null;
        });
        decimalDigits(schema.money, 3, 2);

        validateAsync(schema.email, {
            params: ({value}) => {
                const email = value();
                return email.includes("@") ? email : undefined!;
            },
            factory: this.createEmailCheckResource,
            onSuccess: (result) => {
                return result ? null : { kind: "already-taken" };
            },
            onError: (error) => {
                return {kind: "server-error"};
            },
        });
    }, {
        submission: {
            action: async (data) => {
                console.log("Form submitted with data:", data().value());

                return new Promise<void>(resolve => {
                    setTimeout(() => {
                        resolve();
                    }, 1000);
                })
            },
            ignoreValidators: "all",
        }
    });

    private createEmailCheckResource(emailSignal: Signal<string | undefined>) {
        return resource({
            params: emailSignal,
            loader: async ({ params: email }) => {
                if (!email) {
                    return undefined;
                }
                return new Promise<boolean>(resolve => {
                    setTimeout(() => {
                        resolve(email !== "vincent.lycoops@horus-software.be");
                    }, 1000);
                });
            },
        })
    }

    public constructor() {
        effect(() => {
            console.log("Signal changed: ", this.registrationData());
        });

        effect(() => {
            console.log("Form data changed: ", this.registrationForm.email().value());
        });

        effect(() => {
            console.log("Form changed: ", this.registrationForm.email());
        });

        const paymentStatus = this.paymentStatus();

        switch (paymentStatus) {
            case "paid":
                break;
            case "not-paid":
                break;
            default: throw paymentStatus satisfies never;
        }
    }

    protected onSubmit(event: SubmitEvent) {
        alert(JSON.stringify(this.registrationData(), undefined, 2));
    }
}
