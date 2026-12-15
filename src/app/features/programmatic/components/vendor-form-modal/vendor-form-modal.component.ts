/** Angular Imports */
import { Component, OnInit, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Input, Modal, Textarea } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiVendor,
    SaveVendorDto,
    VendorKeyValue,
} from '@core/services/programmatic/programmatic.interfaces';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';

/** Text fields of the vendor form. */
type VendorField = 'name' | 'vendorKey' | 'description' | 'apiUrl';

/** Modal that creates or updates a programmatic vendor. */
@Component({
    selector: 'app-vendor-form-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, FormsModule, Input, Modal, Textarea],
    templateUrl: './vendor-form-modal.component.html',
    styleUrl: './vendor-form-modal.component.scss',
})
export class VendorFormModalComponent implements OnInit {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Vendor being edited, or null when creating. */
    public readonly vendor = input<ApiVendor | null>(null);

    /** Vendor keys used by other vendors. */
    public readonly takenKeys = input<string[]>([]);

    /** Whether the save request is running. */
    public readonly isSaving = input<boolean>(false);

    /** Emitted with the vendor details. */
    public readonly save = output<SaveVendorDto>();

    /** Emitted when the modal is dismissed. */
    public readonly closed = output<void>();

    /** Text field values. */
    protected readonly fields = signal<Record<VendorField, string>>({
        name: '',
        vendorKey: '',
        description: '',
        apiUrl: '',
    });

    /** Key and value rows; there is always at least one. */
    protected readonly rows = signal<VendorKeyValue[]>([{ key: '', value: '' }]);

    /** Whether another vendor already uses the key. */
    protected readonly isKeyTaken = computed<boolean>(() => {
        const typed = this.fields().vendorKey.trim().toLowerCase();
        return this.takenKeys().some((key) => key.toLowerCase() === typed);
    });

    /** Whether the address is missing the web protocol. */
    protected readonly isUrlInvalid = computed<boolean>(() => {
        const url = this.fields().apiUrl.trim();
        return !!url && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(url);
    });

    /** Whether two rows use the same key. */
    protected readonly hasDuplicateRows = computed<boolean>(() => {
        const keys = this.rows()
            .map((row) => row.key.trim().toLowerCase())
            .filter(Boolean);
        return new Set(keys).size !== keys.length;
    });

    /** Whether the form can be saved. */
    protected readonly canSave = computed<boolean>(() => {
        const { name, vendorKey, apiUrl } = this.fields();
        return (
            !!name.trim() &&
            !!vendorKey.trim() &&
            !!apiUrl.trim() &&
            !this.isKeyTaken() &&
            !this.isUrlInvalid() &&
            !this.hasDuplicateRows() &&
            !this.isSaving()
        );
    });

    /** Fills the form from the vendor being edited. */
    public ngOnInit(): void {
        const vendor = this.vendor();
        if (!vendor) return;
        const { name, vendorKey, description, apiUrl, keyValues } = vendor;
        this.fields.set({ name, vendorKey, description, apiUrl });
        if (keyValues.length) this.rows.set(keyValues.map((row) => ({ ...row })));
    }

    /**
     * Records a text field.
     *
     * @param field - Field to change.
     * @param event - Input event.
     */
    protected onField(field: VendorField, event: Event): void {
        const value = (event.target as HTMLInputElement).value;
        this.fields.update((fields) => ({ ...fields, [field]: value }));
    }

    /**
     * Records a key or value.
     *
     * @param index - Row to change.
     * @param part - Key or value.
     * @param event - Input event.
     */
    protected onRow(index: number, part: keyof VendorKeyValue, event: Event): void {
        const value = (event.target as HTMLInputElement).value;
        this.rows.update((rows) =>
            rows.map((row, i) => (i === index ? { ...row, [part]: value } : row)),
        );
    }

    /** Adds an empty key and value row. */
    protected addRow(): void {
        this.rows.update((rows) => [...rows, { key: '', value: '' }]);
    }

    /**
     * Removes a row.
     *
     * @param index - Row to remove.
     */
    protected removeRow(index: number): void {
        this.rows.update((rows) => rows.filter((_, i) => i !== index));
    }

    /** Emits the form value, leaving out empty rows. */
    protected onSave(): void {
        if (!this.canSave()) return;
        const { name, vendorKey, description, apiUrl } = this.fields();
        this.save.emit({
            name: name.trim(),
            vendorKey: vendorKey.trim(),
            description: description.trim(),
            apiUrl: apiUrl.trim(),
            keyValues: this.rows().filter((row) => row.key.trim() || row.value.trim()),
        });
    }
}
