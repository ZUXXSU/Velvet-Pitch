import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../theme/velvet_tokens.dart';
import 'glass/glass_buttons.dart';

class PillInput extends StatelessWidget {
  final TextEditingController? controller;
  final String? hint;
  final String? label;
  final IconData? leadingIcon;
  final String? prefixText;
  final IconData? trailingIcon;
  final VoidCallback? onTrailing;
  final bool trailingInk;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final bool obscureText;
  final int maxLines;
  final int? maxLength;
  final bool enabled;
  final bool autofocus;
  final List<TextInputFormatter>? inputFormatters;
  final TextCapitalization textCapitalization;
  final String? errorText;
  final FocusNode? focusNode;

  const PillInput({
    super.key,
    this.controller,
    this.hint,
    this.label,
    this.leadingIcon,
    this.prefixText,
    this.trailingIcon,
    this.onTrailing,
    this.trailingInk = true,
    this.keyboardType,
    this.textInputAction,
    this.onChanged,
    this.onSubmitted,
    this.obscureText = false,
    this.maxLines = 1,
    this.maxLength,
    this.enabled = true,
    this.autofocus = false,
    this.inputFormatters,
    this.textCapitalization = TextCapitalization.none,
    this.errorText,
    this.focusNode,
  });

  @override
  Widget build(BuildContext context) {
    final b = context.velvet;
    final tt = Theme.of(context).textTheme;
    final multi = maxLines > 1;
    final field = TextField(
      controller: controller,
      focusNode: focusNode,
      keyboardType: keyboardType,
      textInputAction: textInputAction,
      onChanged: onChanged,
      onSubmitted: onSubmitted,
      obscureText: obscureText,
      maxLines: maxLines,
      maxLength: maxLength,
      enabled: enabled,
      autofocus: autofocus,
      inputFormatters: inputFormatters,
      textCapitalization: textCapitalization,
      style: tt.bodyLarge?.copyWith(color: b.onSurface),
      decoration: InputDecoration(
        hintText: hint,
        prefixText: prefixText,
        counterText: '',
        errorText: errorText,
        filled: true,
        fillColor: b.surfaceSolid,
        prefixIcon: leadingIcon == null
            ? null
            : Padding(
                padding: const EdgeInsets.only(left: 18, right: 8),
                child: Icon(leadingIcon, size: 20, color: b.onSurfaceVariant),
              ),
        prefixIconConstraints: const BoxConstraints(minWidth: 0, minHeight: 0),
        contentPadding: EdgeInsets.symmetric(horizontal: 22, vertical: multi ? 18 : 20),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(multi ? 28 : 999), borderSide: BorderSide.none),
        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(multi ? 28 : 999), borderSide: BorderSide.none),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(multi ? 28 : 999),
          borderSide: BorderSide(color: b.accent, width: 1.5),
        ),
        suffixIcon: trailingIcon == null
            ? null
            : Padding(
                padding: const EdgeInsets.all(6),
                child: GlassIconButton(icon: trailingIcon!, onPressed: onTrailing, rose: trailingInk, size: 48, iconSize: 20, blur: false),
              ),
      ),
    );
    if (label == null) return field;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 18, bottom: 6),
          child: Text(label!, style: tt.labelLarge?.copyWith(color: b.onSurfaceVariant)),
        ),
        field,
      ],
    );
  }
}
