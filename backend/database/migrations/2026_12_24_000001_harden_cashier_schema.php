<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        // A product may only use a category owned by the same outlet.
        Schema::table('categories', function (Blueprint $table): void {
            $table->unique(['id', 'outlet_id'], 'categories_id_outlet_id_unique');
        });

        Schema::table('products', function (Blueprint $table): void {
            $table->dropForeign('products_category_id_foreign');
            $table->foreign(['category_id', 'outlet_id'], 'products_category_outlet_foreign')
                ->references(['id', 'outlet_id'])
                ->on('categories')
                ->restrictOnDelete();
        });

        // One line per product in an order; quantities belong on that line.
        Schema::table('order_items', function (Blueprint $table): void {
            $table->unique(['order_id', 'product_id'], 'order_items_order_product_unique');
        });

        DB::statement("ALTER TABLE outlets ADD CONSTRAINT outlets_tax_rate_check CHECK (tax_rate BETWEEN 0 AND 100)");
        DB::statement("ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('admin', 'cashier'))");
        DB::statement("ALTER TABLE products ADD CONSTRAINT products_price_check CHECK (price >= 0)");
        DB::statement("ALTER TABLE orders ADD CONSTRAINT orders_status_check CHECK (status IN ('open', 'paid'))");
        DB::statement("ALTER TABLE orders ADD CONSTRAINT orders_type_check CHECK (order_type IN ('dine_in', 'takeaway'))");
        DB::statement("ALTER TABLE orders ADD CONSTRAINT orders_amounts_check CHECK (subtotal >= 0 AND tax >= 0 AND total >= 0 AND total = subtotal + tax)");
        DB::statement("ALTER TABLE orders ADD CONSTRAINT orders_paid_at_check CHECK ((status = 'open' AND paid_at IS NULL) OR (status = 'paid' AND paid_at IS NOT NULL))");
        DB::statement("ALTER TABLE order_items ADD CONSTRAINT order_items_amounts_check CHECK (quantity BETWEEN 1 AND 99 AND unit_price >= 0 AND line_total = quantity * unit_price)");
        DB::statement("ALTER TABLE payments ADD CONSTRAINT payments_method_check CHECK (method IN ('cash', 'qris', 'debit'))");
        DB::statement("ALTER TABLE payments ADD CONSTRAINT payments_amounts_check CHECK (amount >= 0 AND ((method = 'cash' AND received_amount >= amount AND change_amount = received_amount - amount) OR (method IN ('qris', 'debit') AND received_amount = amount AND change_amount = 0)))");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE payments DROP CONSTRAINT payments_amounts_check');
        DB::statement('ALTER TABLE payments DROP CONSTRAINT payments_method_check');
        DB::statement('ALTER TABLE order_items DROP CONSTRAINT order_items_amounts_check');
        DB::statement('ALTER TABLE orders DROP CONSTRAINT orders_paid_at_check');
        DB::statement('ALTER TABLE orders DROP CONSTRAINT orders_amounts_check');
        DB::statement('ALTER TABLE orders DROP CONSTRAINT orders_type_check');
        DB::statement('ALTER TABLE orders DROP CONSTRAINT orders_status_check');
        DB::statement('ALTER TABLE products DROP CONSTRAINT products_price_check');
        DB::statement('ALTER TABLE users DROP CONSTRAINT users_role_check');
        DB::statement('ALTER TABLE outlets DROP CONSTRAINT outlets_tax_rate_check');

        Schema::table('order_items', function (Blueprint $table): void {
            $table->dropUnique('order_items_order_product_unique');
        });

        Schema::table('products', function (Blueprint $table): void {
            $table->dropForeign('products_category_outlet_foreign');
            $table->foreign('category_id')->references('id')->on('categories')->nullOnDelete();
        });

        Schema::table('categories', function (Blueprint $table): void {
            $table->dropUnique('categories_id_outlet_id_unique');
        });
    }
};
