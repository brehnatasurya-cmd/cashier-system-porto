<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('outlets', function (Blueprint $table) { $table->id(); $table->string('name'); $table->string('timezone')->default('Asia/Jakarta'); $table->unsignedSmallInteger('tax_rate')->default(10); $table->timestamps(); });
        Schema::create('users', function (Blueprint $table) { $table->id(); $table->foreignId('outlet_id')->constrained()->cascadeOnDelete(); $table->string('name'); $table->string('username')->unique(); $table->string('password'); $table->string('role')->default('cashier'); $table->boolean('is_active')->default(true); $table->rememberToken(); $table->timestamps(); });
        Schema::create('password_reset_tokens', function (Blueprint $table) { $table->string('email')->primary(); $table->string('token'); $table->timestamp('created_at')->nullable(); });
        Schema::create('categories', function (Blueprint $table) { $table->id(); $table->foreignId('outlet_id')->constrained()->cascadeOnDelete(); $table->string('name'); $table->unsignedInteger('sort_order')->default(0); $table->timestamps(); $table->unique(['outlet_id', 'name']); });
        Schema::create('products', function (Blueprint $table) { $table->id(); $table->foreignId('outlet_id')->constrained()->cascadeOnDelete(); $table->foreignId('category_id')->nullable()->constrained()->nullOnDelete(); $table->string('name'); $table->unsignedBigInteger('price'); $table->unsignedInteger('stock')->default(0); $table->unsignedInteger('low_stock_threshold')->default(5); $table->text('image_url')->nullable(); $table->boolean('is_available')->default(true); $table->timestamps(); $table->index(['outlet_id', 'is_available']); });
        Schema::create('orders', function (Blueprint $table) { $table->id(); $table->foreignId('outlet_id')->constrained()->restrictOnDelete(); $table->foreignId('user_id')->constrained()->restrictOnDelete(); $table->string('number')->unique(); $table->string('status')->default('open'); $table->string('order_type'); $table->string('table_number')->nullable(); $table->string('note', 500)->nullable(); $table->unsignedBigInteger('subtotal')->default(0); $table->unsignedBigInteger('tax')->default(0); $table->unsignedBigInteger('total')->default(0); $table->timestampTz('paid_at')->nullable(); $table->timestamps(); $table->index(['outlet_id', 'status', 'paid_at']); });
        Schema::create('order_items', function (Blueprint $table) { $table->id(); $table->foreignId('order_id')->constrained()->cascadeOnDelete(); $table->foreignId('product_id')->constrained()->restrictOnDelete(); $table->string('name_snapshot'); $table->unsignedBigInteger('unit_price'); $table->unsignedInteger('quantity'); $table->unsignedBigInteger('line_total'); });
        Schema::create('payments', function (Blueprint $table) { $table->id(); $table->foreignId('order_id')->unique()->constrained()->restrictOnDelete(); $table->string('method'); $table->unsignedBigInteger('amount'); $table->unsignedBigInteger('received_amount'); $table->unsignedBigInteger('change_amount')->default(0); $table->timestampTz('paid_at'); $table->timestamps(); });
        Schema::create('sessions', function (Blueprint $table) { $table->string('id')->primary(); $table->foreignId('user_id')->nullable()->index(); $table->string('ip_address', 45)->nullable(); $table->text('user_agent')->nullable(); $table->longText('payload'); $table->integer('last_activity')->index(); });
        Schema::create('cache', function (Blueprint $table) { $table->string('key')->primary(); $table->mediumText('value'); $table->integer('expiration')->index(); });
        Schema::create('cache_locks', function (Blueprint $table) { $table->string('key')->primary(); $table->string('owner'); $table->integer('expiration')->index(); });
        Schema::create('personal_access_tokens', function (Blueprint $table) { $table->id(); $table->morphs('tokenable'); $table->string('name'); $table->string('token', 64)->unique(); $table->text('abilities')->nullable(); $table->timestamp('last_used_at')->nullable(); $table->timestamp('expires_at')->nullable()->index(); $table->timestamps(); });
    }

    public function down(): void
    {
        Schema::dropIfExists('personal_access_tokens'); Schema::dropIfExists('cache_locks'); Schema::dropIfExists('cache'); Schema::dropIfExists('sessions'); Schema::dropIfExists('payments'); Schema::dropIfExists('order_items'); Schema::dropIfExists('orders'); Schema::dropIfExists('products'); Schema::dropIfExists('categories'); Schema::dropIfExists('password_reset_tokens'); Schema::dropIfExists('users'); Schema::dropIfExists('outlets');
    }
};
